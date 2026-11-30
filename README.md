# DocteurFlotte ? Enterprise Fleet Intelligence & Operational Governance

Enterprise-grade multi-tenant SaaS platform for operational fleet management, predictive maintenance orchestration, telematics ingestion, and financial control.

---

## Overview

**DocteurFlotte** unifies real-time vehicle telematics, preventive and predictive maintenance workflows, inventory & parts procurement, and financial governance in a single modular platform built for high-reliability fleet operations.

### Core Capabilities

- **Multi-Tenant Operational Platform** ? Strict tenant isolation and role-based access control across web and API workspaces.
- **Vendor-Agnostic Telematics** ? Unified ingestion pipeline supporting standard automotive and heavy-duty protocols alongside major telematics gateways.
- **Maintenance & Asset Lifecycle** ? Preventive scheduling, work order management, parts & warehouse inventory control, and asset health tracking.
- **Decision & Governance Engine** ? Auditable operational workflows with separation of duties, dispatch validation, and outcome verification.
- **Trilingual Workspace** ? Full support for French, Arabic (RTL), and English.

---

## Repository Structure

```text
docteurflotte_worldclass_2027/
??? apps/
?   ??? api/            # NestJS backend API
?   ??? web/            # Next.js App Router web application
??? packages/
?   ??? contracts/      # Shared TypeScript contracts & validation schemas
??? infra/              # Local development infrastructure definitions
```

---

## Local Development

### Prerequisites

- **Node.js** >= 20
- **pnpm** >= 11
- **Docker** & **Docker Compose**

### Setup

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Start local infrastructure services
docker compose -f infra/compose.yaml up -d

# 3. Build shared packages
pnpm --filter @docteurflotte/contracts build

# 4. Run applications in development mode
pnpm dev:api
pnpm dev:web
```

### Quality Checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

---

## License & Confidentiality

? 2026?2027 **DocteurFlotte**. All rights reserved.  
Proprietary and confidential software. Unauthorized copying, distribution, or disclosure is strictly prohibited.
