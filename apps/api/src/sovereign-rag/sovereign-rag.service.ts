// Fichier : apps/api/src/sovereign-rag/sovereign-rag.service.ts
import { Injectable, Logger, Optional } from '@nestjs/common';
import { DatabaseService, runInSystemContext, runInTenantContext } from '../database/database.service';
import { OllamaSovereignService } from '../copilot/ollama-sovereign.service';
import { WebKnowledgeSearchService } from './services/web-knowledge-search.service';
import {
  IngestKnowledgeItemDto,
  KnowledgeCategory,
  KnowledgeQueryResponse,
  KnowledgeSearchResult,
  QueryKnowledgeDto,
} from './dto/sovereign-rag.dto';
import { OEM_ENACTA_SEEDS } from './seeds/oem-enacta-knowledge.seed';
import { loadMasterCatalogSeeds } from './seeds/oem-catalog-loader';

@Injectable()
export class SovereignRagService {
  private readonly logger = new Logger(SovereignRagService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    @Optional() private readonly ollamaService?: OllamaSovereignService,
    @Optional() private readonly webSearchService?: WebKnowledgeSearchService,
  ) {}

  /**
   * Ingestion structurée d'un document ou d'une fiche technique OEM / ENACTA.
   */
  async ingestItem(item: IngestKnowledgeItemDto): Promise<string> {
    const query = `
      INSERT INTO sovereign_knowledge_vault (
        tenant_id, category, manufacturer, model_series, subsystem,
        section_title, content, structured_specs, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
      RETURNING id;
    `;
    const params = [
      item.tenant_id || null,
      item.category,
      item.manufacturer,
      item.model_series,
      item.subsystem,
      item.section_title,
      item.content,
      JSON.stringify(item.structured_specs || {}),
    ];

    const res = item.tenant_id
      ? await runInTenantContext(this.databaseService, item.tenant_id, (client) =>
          client.query(query, params),
        )
      : await runInSystemContext(this.databaseService, (client) => client.query(query, params));

    return res.rows[0].id;
  }

  /**
   * Initialise le catalogue officiel des manuels OEM (Kerax, Shacman, Actros, SNVI, MAN, Scania, Toyota...)
   * et de la réglementation ENACTA Algérie.
   */
  async seedKnowledgeVault(): Promise<{ inserted: number; total: number }> {
    let inserted = 0;

    // 1. Manuels précis et réglementation ENACTA + 54 véhicules du master catalog
    const allSeeds: IngestKnowledgeItemDto[] = [
      ...OEM_ENACTA_SEEDS,
      ...loadMasterCatalogSeeds(),
    ];

    return runInSystemContext(this.databaseService, async (client) => {
      for (const seed of allSeeds) {
        const checkQuery = `
          SELECT id FROM sovereign_knowledge_vault 
          WHERE manufacturer = $1 AND section_title = $2 AND tenant_id IS NULL;
        `;
        const existing = await client.query(checkQuery, [seed.manufacturer, seed.section_title]);

        if (existing.rows.length === 0) {
          await client.query(
            `INSERT INTO sovereign_knowledge_vault (
               tenant_id, category, manufacturer, model_series, subsystem,
               section_title, content, structured_specs, updated_at
             ) VALUES (NULL, $1, $2, $3, $4, $5, $6, $7, NOW())`,
            [
              seed.category,
              seed.manufacturer,
              seed.model_series,
              seed.subsystem,
              seed.section_title,
              seed.content,
              JSON.stringify(seed.structured_specs || {}),
            ],
          );
          inserted++;
        }
      }

      const countRes = await client.query(
        'SELECT count(*)::int as count FROM sovereign_knowledge_vault WHERE tenant_id IS NULL;',
      );
      return {
        inserted,
        total: countRes.rows[0]?.count || 0,
      };
    });
  }

  /**
   * Recherche Hybride RRF (Reciprocal Rank Fusion) combinant BM25 et trigrammes sémantiques.
   * Avec repli Web technique & auto-ingestion souveraine en cas de cache miss.
   */
  async searchHybrid(dto: QueryKnowledgeDto, tenantId?: string): Promise<KnowledgeQueryResponse> {
    const startTime = Date.now();

    const cleanedQuery = dto.query.trim();
    const limit = dto.limit || 5;

    // Détection de codes DTC exacts (ex: SPN 3216, P0087)
    const isDtcQuery = /^(SPN|P\d|DTC|MID)/i.test(cleanedQuery);

    // Extraction de tokens significatifs (longueur >= 3) pour recherche flexible en OR
    const tokens = cleanedQuery
      .toLowerCase()
      .replace(/[^a-z0-9\s]/gi, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    const tokenQuery = tokens.length > 0 ? tokens.join(' | ') : cleanedQuery;

    const sqlQuery = `
      WITH scored_docs AS (
        SELECT 
          id,
          category,
          manufacturer,
          model_series,
          subsystem,
          section_title,
          content,
          structured_specs,
          tsv_content,
          COALESCE(ts_rank_cd(tsv_content, to_tsquery('french', $1)), 0) as lex_score,
          GREATEST(
            similarity(section_title, $2),
            similarity(manufacturer || ' ' || model_series || ' ' || section_title, $2)
          ) as trgm_title_score,
          similarity(content, $2) as trgm_content_score,
          (
            CASE WHEN (manufacturer || ' ' || model_series || ' ' || section_title) ILIKE '%' || $2 || '%' THEN 2.0 ELSE 0.0 END +
            CASE WHEN section_title ILIKE '%' || $2 || '%' THEN 1.0 ELSE 0.0 END +
            CASE WHEN content ILIKE '%' || $2 || '%' THEN 0.5 ELSE 0.0 END +
            CASE WHEN structured_specs::text ILIKE '%' || $2 || '%' THEN 0.8 ELSE 0.0 END
          ) as exact_boost
        FROM sovereign_knowledge_vault
        WHERE 
          ($3::uuid IS NULL AND tenant_id IS NULL)
          OR (tenant_id IS NULL OR tenant_id = $3::uuid)
      ),
      filtered_docs AS (
        SELECT * FROM scored_docs
        WHERE 
          ($4::text IS NULL OR manufacturer ILIKE $4)
          AND ($5::text IS NULL OR subsystem ILIKE $5)
          AND ($6::text IS NULL OR category = $6)
          AND (lex_score > 0.0001 OR trgm_title_score > 0.04 OR trgm_content_score > 0.02 OR exact_boost > 0)
      ),
      ranked_docs AS (
        SELECT 
          *,
          RANK() OVER (ORDER BY (lex_score * 3.0 + trgm_title_score * 2.5 + exact_boost * 2.0) DESC) as rank_lex,
          RANK() OVER (ORDER BY (trgm_title_score * 2.0 + trgm_content_score + exact_boost) DESC) as rank_sem
        FROM filtered_docs
      )
      SELECT 
        id,
        category,
        manufacturer,
        model_series,
        subsystem,
        section_title,
        content,
        structured_specs,
        rank_lex,
        rank_sem,
        ROUND(( (1.0 / (60.0 + rank_lex)) + (1.0 / (60.0 + rank_sem)) )::numeric, 5) as rrf_score
      FROM ranked_docs
      ORDER BY rrf_score DESC, rank_lex ASC
      LIMIT $7;
    `;

    const sqlParams = [
      tokenQuery || 'moteur',
      cleanedQuery,
      tenantId || null,
      dto.manufacturer ? `%${dto.manufacturer}%` : null,
      dto.subsystem ? `%${dto.subsystem}%` : null,
      dto.category || null,
      limit,
    ];
    const res = tenantId
      ? await runInTenantContext(this.databaseService, tenantId, (client) =>
          client.query(sqlQuery, sqlParams),
        )
      : await runInSystemContext(this.databaseService, (client) =>
          client.query(sqlQuery, sqlParams),
        );

    let results: KnowledgeSearchResult[] = res.rows.map((r) => ({
      id: r.id,
      category: r.category,
      manufacturer: r.manufacturer,
      model_series: r.model_series,
      subsystem: r.subsystem,
      section_title: r.section_title,
      content: r.content,
      structured_specs: r.structured_specs || {},
      lexical_rank: Number(r.rank_lex),
      semantic_rank: Number(r.rank_sem),
      rrf_score: Number(r.rrf_score),
    }));

    let webSearchApplied = false;

    // ── REPLI WEB TECHNIQUE SOUVERAIN (FALLBACK & AUTO-INGESTION) ──
    // Déclenché si aucun résultat local n'est satisfaisant ou si recherche Web explicitement cochée
    const isLocalMatchSatisfying =
      results.length > 0 &&
      results[0].rrf_score >= 0.0325 &&
      !dto.enable_web_search;

    if (!isLocalMatchSatisfying && this.webSearchService) {
      try {
        this.logger.log(`[RAG Souverain] Déclenchement de la recherche Web & Ingestion pour "${cleanedQuery}"`);
        const webSnippets = await this.webSearchService.searchWebSnippets(cleanedQuery);
        const newKnowledgeItem = await this.webSearchService.synthesizeAndFormatKnowledge(
          cleanedQuery,
          webSnippets,
        );

        if (newKnowledgeItem) {
          // Auto-ingestion dans le coffre souverain pour que l'info soit désormais locale
          const newDocId = await this.ingestItem(newKnowledgeItem);
          webSearchApplied = true;

          const webResult: KnowledgeSearchResult = {
            id: newDocId,
            category: newKnowledgeItem.category,
            manufacturer: newKnowledgeItem.manufacturer,
            model_series: newKnowledgeItem.model_series,
            subsystem: newKnowledgeItem.subsystem,
            section_title: newKnowledgeItem.section_title,
            content: newKnowledgeItem.content,
            structured_specs: newKnowledgeItem.structured_specs || {},
            lexical_rank: 1,
            semantic_rank: 1,
            rrf_score: 0.03333,
            is_web_fallback: true,
          };

          if (results.length === 0 || dto.enable_web_search) {
            results.unshift(webResult);
          } else {
            results.push(webResult);
          }
        }
      } catch (webErr: unknown) {
        const msg = webErr instanceof Error ? webErr.message : String(webErr);
        this.logger.warn(`Échec de la recherche Web de secours: ${msg}`);
      }
    }

    let synthesis: string | undefined = undefined;

    // Synthèse explicative optionnelle par Qwen (exclusivement si demandée)
    if (dto.include_synthesis && results.length > 0 && this.ollamaService) {
      try {
        const topDoc = results[0];
        const promptSynthesis = `En tant qu'expert technique de flotte poids lourds en Algérie, résume en 2 à 3 phrases claires la recommandation suivante pour un chef d'atelier :
Sujet : ${topDoc.section_title}
Constructeur / Référence : ${topDoc.manufacturer} (${topDoc.model_series})
Contenu technique : ${topDoc.content}
Spécifications chiffrées : ${JSON.stringify(topDoc.structured_specs)}
Réponds de manière concise, précise et directement applicable.`;

        synthesis =
          (await this.ollamaService.generate(promptSynthesis, {
            system: `Tu es le Conseiller Technique Souverain DocteurFlotte. Réponds en français technique rigoureux.`,
            callerModule: 'OEM_RESOLVER',
          })) || undefined;
      } catch (err) {
        this.logger.warn(`Synthèse LLM non disponible, retour des résultats déterministes: ${err}`);
      }
    }

    return {
      query: cleanedQuery,
      total_found: results.length,
      results,
      rrf_fused: true,
      synthesis,
      execution_ms: Date.now() - startTime,
      web_search_applied: webSearchApplied,
    };
  }

  /**
   * Extraction directe et déterministe de spécifications numériques pures (sans LLM).
   * Utilisé par les calculateurs physiques et les contrôleurs de conformité ENACTA.
   */
  async getExactSpecs(
    manufacturer: string,
    subsystem: string,
    modelSeries?: string,
  ): Promise<Array<{ section_title: string; structured_specs: Record<string, unknown> }>> {
    const query = `
      SELECT section_title, structured_specs
      FROM sovereign_knowledge_vault
      WHERE 
        manufacturer ILIKE $1 
        AND subsystem ILIKE $2
        AND ($3::text IS NULL OR model_series ILIKE $3)
      ORDER BY created_at ASC;
    `;

    const res = await runInSystemContext(this.databaseService, (client) =>
      client.query(query, [
        `%${manufacturer}%`,
        `%${subsystem}%`,
        modelSeries ? `%${modelSeries}%` : null,
      ]),
    );

    return res.rows.map((r) => ({
      section_title: r.section_title,
      structured_specs: r.structured_specs || {},
    }));
  }

  /**
   * Statistiques globales du coffre-fort de connaissances souveraines.
   */
  async getVaultStats(): Promise<Record<string, unknown>> {
    const catQuery = `
      SELECT category, count(*)::int as count 
      FROM sovereign_knowledge_vault 
      GROUP BY category;
    `;
    const mfgQuery = `
      SELECT manufacturer, count(*)::int as count 
      FROM sovereign_knowledge_vault 
      GROUP BY manufacturer;
    `;

    const [catRes, mfgRes] = await runInSystemContext(this.databaseService, (client) =>
      Promise.all([client.query(catQuery), client.query(mfgQuery)]),
    );

    return {
      by_category: catRes.rows.reduce((acc, row) => ({ ...acc, [row.category]: row.count }), {}),
      by_manufacturer: mfgRes.rows.reduce((acc, row) => ({ ...acc, [row.manufacturer]: row.count }), {}),
    };
  }
}
