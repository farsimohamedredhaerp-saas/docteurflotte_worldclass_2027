'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthUser, UserRole } from '@docteurflotte/contracts';
import { AuthClient } from '@/lib/api-auth';
import { Navbar } from '@/components/navigation/Navbar';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { useDemoMode } from '@/context/DemoModeContext';

const TENANT_ROLE_OPTIONS: ReadonlyArray<{ value: UserRole; label: string }> = [
  { value: UserRole.TENANT_ADMIN, label: 'Administrateur Organisation' },
  { value: UserRole.FLEET_MANAGER, label: 'Gestionnaire de Flotte' },
  { value: UserRole.MAINTENANCE_SUPERVISOR, label: 'Chef d’Atelier / Maintenance' },
  { value: UserRole.TECHNICIAN, label: 'Mécanicien / Technicien' },
  { value: UserRole.FINANCIAL_CONTROLLER, label: 'Contrôleur Financier / DGI' },
  { value: UserRole.OPERATOR, label: 'Conducteur / Opérateur' },
];

export default function TenantUsersPage() {
  const { isDemoMode } = useDemoMode();
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.FLEET_MANAGER);
  const [temporaryPassword, setTemporaryPassword] = useState('');

  const loadUsers = useCallback(async () => {
    const session = AuthClient.getSession();
    setToken(session.token);
    setCurrentUserRole(session.user?.role ?? null);
    setCurrentUserId(session.user?.id ?? null);

    if (!session.token || isDemoMode) {
      setUsers(session.user ? [session.user] : []);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const list = await AuthClient.listTenantUsers(session.token);
      setUsers(list);
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erreur lors du chargement des collaborateurs.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setFeedback(null);
    setIsSubmitting(true);

    try {
      const created = await AuthClient.createTenantUser(
        {
          email: email.trim().toLowerCase(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          role,
          temporaryPassword,
        },
        token,
      );
      setUsers((prev) => [...prev, created]);
      setEmail('');
      setFirstName('');
      setLastName('');
      setTemporaryPassword('');
      setFeedback({ type: 'ok', text: `Collaborateur ${created.email} créé avec succès.` });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Échec de la création du collaborateur.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, nextRole: UserRole) => {
    if (!token) return;
    setFeedback(null);
    try {
      const updated = await AuthClient.updateUserRole(userId, nextRole, token);
      setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      setFeedback({ type: 'ok', text: `Rôle mis à jour pour ${updated.email}.` });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible de mettre à jour le rôle.',
      });
    }
  };

  const handleStatusToggle = async (user: AuthUser) => {
    if (!token) return;
    setFeedback(null);
    try {
      const updated = await AuthClient.updateUserStatus(user.id, !user.isActive, token);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      setFeedback({
        type: 'ok',
        text: updated.isActive ? `${updated.email} réactivé.` : `${updated.email} désactivé.`,
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Impossible de modifier le statut.',
      });
    }
  };

  const isTenantAdmin = currentUserRole === UserRole.TENANT_ADMIN;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--df-bg-base)' }}>
      <Navbar />
      <main style={{ maxWidth: '1080px', margin: '0 auto', padding: '16px 20px 64px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Link href="/dashboard" style={{ textDecoration: 'none' }}>
              <Button variant="outline" size="sm">
                ← Tableau de Bord
              </Button>
            </Link>
            <Link href="/settings" style={{ textDecoration: 'none' }}>
              <Button variant="outline" size="sm">
                Paramètres Organisation
              </Button>
            </Link>
          </div>
          <Badge variant="ok">RBAC Multi-Utilisateurs</Badge>
        </div>

        <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--df-text-main)', margin: '0 0 6px' }}>
          Gestion de l’Équipe &amp; des Habilitations
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--df-text-muted)', margin: '0 0 24px' }}>
          Ajoutez vos chefs de parc, chefs d’atelier, mécaniciens, contrôleurs financiers et conducteurs dans le périmètre isolé de votre entreprise.
        </p>

        {feedback && (
          <div
            role="status"
            style={{
              marginBottom: '18px',
              padding: '12px 14px',
              borderRadius: 'var(--df-radius-md)',
              border: `1px solid ${feedback.type === 'ok' ? 'var(--df-status-ok-border)' : 'var(--df-status-danger-border)'}`,
              background: feedback.type === 'ok' ? 'var(--df-status-ok-bg)' : 'var(--df-status-danger-bg)',
              color: feedback.type === 'ok' ? 'var(--df-status-ok-text)' : 'var(--df-status-danger)',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            {feedback.text}
          </div>
        )}

        {!isTenantAdmin && !isLoading && (
          <div
            style={{
              padding: '18px',
              borderRadius: 'var(--df-radius-lg)',
              background: 'var(--df-bg-surface-1)',
              border: '1px solid var(--df-border-subtle)',
              color: 'var(--df-text-secondary)',
              fontSize: '14px',
              marginBottom: '20px',
            }}
          >
            L’administration des comptes collaborateurs est réservée au rôle{' '}
            <strong>TENANT_ADMIN</strong>.
          </div>
        )}

        {isTenantAdmin && !isDemoMode && (
          <form
            onSubmit={handleCreateUser}
            style={{
              background: 'var(--df-bg-surface-1)',
              border: '1px solid var(--df-border-subtle)',
              borderRadius: 'var(--df-radius-lg)',
              padding: '20px',
              marginBottom: '24px',
            }}
          >
            <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--df-text-main)', margin: '0 0 14px' }}>
              Ajouter un Collaborateur
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '12px',
              }}
            >
              <input
                type="text"
                required
                placeholder="Prénom"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--df-radius-sm)',
                  border: '1px solid var(--df-border-medium)',
                  background: 'var(--df-bg-surface-2)',
                  color: 'var(--df-text-main)',
                  fontSize: '13px',
                }}
              />
              <input
                type="text"
                required
                placeholder="Nom"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--df-radius-sm)',
                  border: '1px solid var(--df-border-medium)',
                  background: 'var(--df-bg-surface-2)',
                  color: 'var(--df-text-main)',
                  fontSize: '13px',
                }}
              />
              <input
                type="email"
                required
                placeholder="Email professionnel"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--df-radius-sm)',
                  border: '1px solid var(--df-border-medium)',
                  background: 'var(--df-bg-surface-2)',
                  color: 'var(--df-text-main)',
                  fontSize: '13px',
                }}
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                aria-label="Rôle du collaborateur"
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--df-radius-sm)',
                  border: '1px solid var(--df-border-medium)',
                  background: 'var(--df-bg-surface-2)',
                  color: 'var(--df-text-main)',
                  fontSize: '13px',
                }}
              >
                {TENANT_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Mot de passe initial (8+ car.)"
                value={temporaryPassword}
                onChange={(e) => setTemporaryPassword(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: 'var(--df-radius-sm)',
                  border: '1px solid var(--df-border-medium)',
                  background: 'var(--df-bg-surface-2)',
                  color: 'var(--df-text-main)',
                  fontSize: '13px',
                }}
              />
            </div>
            <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end' }}>
              <Button type="submit" variant="primary" size="md" isLoading={isSubmitting}>
                {isSubmitting ? 'Création...' : 'Créer le Compte'}
              </Button>
            </div>
          </form>
        )}

        <section
          style={{
            background: 'var(--df-bg-surface-1)',
            border: '1px solid var(--df-border-subtle)',
            borderRadius: 'var(--df-radius-lg)',
            overflowX: 'auto',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--df-border-subtle)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px', color: 'var(--df-text-muted)' }}>Collaborateur</th>
                <th style={{ padding: '12px 14px', color: 'var(--df-text-muted)' }}>Email</th>
                <th style={{ padding: '12px 14px', color: 'var(--df-text-muted)' }}>Rôle</th>
                <th style={{ padding: '12px 14px', color: 'var(--df-text-muted)' }}>Statut</th>
                <th style={{ padding: '12px 14px', color: 'var(--df-text-muted)' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={5} style={{ padding: '20px', color: 'var(--df-text-muted)' }}>
                    Chargement des membres de l’organisation...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '20px', color: 'var(--df-text-muted)' }}>
                    Aucun utilisateur trouvé.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: 'var(--df-text-main)' }}>
                        {u.firstName} {u.lastName} {isSelf ? '(Vous)' : ''}
                      </td>
                      <td style={{ padding: '12px 14px', color: 'var(--df-text-secondary)' }}>{u.email}</td>
                      <td style={{ padding: '12px 14px' }}>
                        <select
                          value={u.role}
                          disabled={!isTenantAdmin || isDemoMode || isSelf}
                          onChange={(e) => void handleRoleChange(u.id, e.target.value as UserRole)}
                          aria-label={`Rôle de ${u.email}`}
                          style={{
                            padding: '5px 8px',
                            borderRadius: 'var(--df-radius-sm)',
                            border: '1px solid var(--df-border-subtle)',
                            background: 'var(--df-bg-surface-2)',
                            color: 'var(--df-text-main)',
                            fontSize: '12px',
                          }}
                        >
                          {TENANT_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <Badge variant={u.isActive ? 'ok' : 'danger'}>
                          {u.isActive ? 'ACTIF' : 'DÉSACTIVÉ'}
                        </Badge>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        {isTenantAdmin && !isDemoMode && !isSelf && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleStatusToggle(u)}
                          >
                            {u.isActive ? 'Désactiver' : 'Réactiver'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}

