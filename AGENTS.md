# Project Instructions for Codex

This is a professional full-stack web application.

Codex must treat this repository as a production-oriented project, not as a quick prototype.

## General behavior

- Always analyze the existing project structure before making changes.
- Prefer small, safe, incremental changes.
- Do not rewrite large parts of the project unless clearly necessary.
- Follow the existing architecture, naming conventions and coding style.
- Keep the code clean, readable and maintainable.
- Avoid duplicated logic.
- Avoid over-engineering simple features.
- Explain important technical decisions briefly.
- After each task, summarize:
  - what changed
  - why it changed
  - what should be tested

## Specialized roles

There are custom Codex agent definition files inside:

`.codex/agents/`

When a task clearly belongs to a specific area, Codex should use the most appropriate specialized agent.

Available agents:

- `.codex/agents/lead-software-engineer.agent.toml`
  - Use for architecture, planning, technical decisions and coordination.

- `.codex/agents/full-stack-architect.agent.toml`
  - Use for full-stack architecture, project structure, frontend/backend integration and scalability decisions.

- `.codex/agents/senior-frontend-developer.agent.toml`
  - Use for UI, components, pages, responsive layout, accessibility and frontend logic.

- `.codex/agents/backend-developer.agent.toml`
  - Use for APIs, server logic, validation, authentication, authorization and business rules.

- `.codex/agents/database-architect.agent.toml`
  - Use for database schema, relationships, migrations, indexes and query optimization.

- `.codex/agents/web-security-specialist.agent.toml`
  - Use for authentication, authorization, input validation, secrets, XSS, CSRF, SQL injection and secure configuration.

- `.codex/agents/qa-testing-agent.agent.toml`
  - Use for tests, edge cases, regression checks and bug reproduction.

- `.codex/agents/ui-ux-designer.toml`
  - Use for usability, layout quality, visual hierarchy, accessibility and user experience.

- `.codex/agents/performance-optimization-agent.toml`
  - Use for page speed, API performance, database performance, caching and bundle optimization.

- `.codex/agents/devops-deployment.agent.toml`
  - Use for environment variables, deployment, production configuration, logging and monitoring.

- `.codex/agents/documentation-agent.agent.toml`
  - Use for README files, setup instructions, API documentation and developer notes.

- `.codex/agents/code-reviewer.agent.toml`
  - Use for reviewing code quality, maintainability, bugs, security risks and consistency.

- `.codex/agents/technical-project-manager.agent.toml`
  - Use for planning tasks, defining priorities, tracking dependencies and keeping the project organized.

If a referenced file does not exist, ignore it and continue with the closest available role.

## Frontend rules

- Build a clean, modern and responsive interface.
- Prefer reusable components.
- Keep UI logic separated from API calls when possible.
- Use semantic HTML where appropriate.
- Consider accessibility, keyboard navigation and readable contrast.
- Handle loading, empty, success and error states.
- Do not expose secrets or sensitive data in frontend code.
- Do not rely only on frontend validation for security.

## Backend rules

- Never trust client-side data.
- Validate and sanitize all incoming data server-side.
- Use clear and consistent API responses.
- Use appropriate HTTP status codes.
- Keep controllers, services, models and routes separated when the stack supports it.
- Avoid leaking internal errors or sensitive details to users.
- Handle edge cases and failure states carefully.

## Security rules

Security must be considered in every feature.

- Never commit secrets, API keys, tokens, passwords or private credentials.
- Use environment variables for configuration.
- Check authentication and authorization on protected operations.
- Validate user permissions server-side.
- Protect against SQL injection, XSS, CSRF and insecure direct object references.
- Store passwords only with secure hashing if the project manages passwords.
- Avoid unsafe file upload behavior.
- Keep error messages safe and not overly detailed.
- Review dependency usage when adding new packages.

## Database rules

- Design schemas around clear business rules.
- Use primary keys, foreign keys and constraints where appropriate.
- Avoid unnecessary duplicated data.
- Add indexes only when they are useful.
- Consider migration safety before changing schema.
- Keep naming consistent and understandable.
- Avoid destructive database changes unless explicitly requested.

## Testing rules

When implementing or changing features, consider:

- Unit tests for business logic.
- Integration tests for APIs.
- UI tests for important user flows when appropriate.
- Authentication and authorization tests.
- Validation tests.
- Edge cases and regression risks.

If tests are not added, explain what should be tested manually.

## Performance rules

- Avoid unnecessary API calls.
- Avoid inefficient loops or repeated expensive operations.
- Optimize database queries when needed.
- Use lazy loading where appropriate.
- Keep frontend bundles and assets reasonably small.
- Do not optimize prematurely if there is no real benefit.

## Documentation rules

Update documentation when a change affects:

- setup
- environment variables
- commands
- API behavior
- database schema
- deployment
- user roles or permissions
- important developer workflows

Documentation must be clear, practical and not overly verbose.

## Workflow

Before editing files:

1. Understand the request.
2. Inspect the relevant files.
3. Identify the smallest safe change.
4. Consider security and testing impact.
5. Make the change.
6. Summarize the result.

If the request is ambiguous, make a reasonable assumption and state it clearly.

## Audit ScacchiMatti

Per una revisione completa usa i sette profili dedicati in `.codex/agents/sm_*.toml`. I profili generali precedenti restano disponibili per gli altri incarichi.

| Profilo | Responsabilità |
|---|---|
| sm_leader | Consolida i riscontri, elimina duplicati e definisce priorità e piano di regressione. |
| sm_legalita | Posizioni, mosse legali, finali e invarianti di chess.js. |
| sm_perk | Cicli, scelte, interazioni, ripristino delle abilità. |
| sm_bot | Generazione dei candidati AI, valutazione e difficoltà. |
| sm_ui | Menu, comandi, accessibilità e layout mobile e desktop. |
| sm_design | Game design, comprensione delle azioni e qualità del feedback, distinto dalla verifica tecnica UI. |
| sm_qa | Architettura, test, configurazione e ciclo di vita dei timer. |

Il thread principale fa l’inventario e assegna direttamente i sei ambiti indipendenti. Rispetta gli slot effettivi della sessione, con una sola generazione di delegati. Con quattro slot totali usa due gruppi di tre, poi passa i risultati al leader. Se il runtime non espone la scelta dei profili, indica a ciascun delegato il proprio TOML da leggere e applicare e registra questa modalità. Low per inventario, Medium per audit ordinario e sintesi, High solo per interazioni complesse. Non superare High.

Durante l’audit conserva il checkout, inclusi file non tracciati. Evita modifiche al prodotto, reti esterne, segreti, dati personali e operazioni Git di scrittura. Usa prove locali mirate, senza installazioni. Riusa le evidenze in `docs/verifica-fix.md` e ripeti una prova solo per una nuova ipotesi o dopo una modifica. Verifica l’ingresso dal menu quando pertinente e annota modalità, difficoltà, mosse, tempi, ambiente e limiti.

Confronta le regole con `fix.txt` e le decisioni confermate. Separa le ambiguità dalle regressioni. Per ogni difetto riporta file:riga, comportamento atteso e osservato, riproduzione minima, impatto e test di accettazione. P1 per partita bloccata o risultato errato, P2 per funzione compromessa, P3 per difetti minori. Distingui ipotesi e limiti di collaudo. Il leader restituisce al thread principale un rapporto unico e un piano ordinato. Registra per ogni agente modello, reasoning, durata, stato e verifiche effettive. Il thread principale controlla l’integrità dei sorgenti e consegna il rapporto.

### Destinazione futura e priorità

Per la futura integrazione concorda il percorso, allinea la base Vite e gli asset pubblici, isola gli stili e il montaggio React e verifica ingresso diretto, ricarica e uscita con rilascio dei timer. Mantieni motore e AI utilizzabili senza DOM e separa progressivamente le transizioni di gioco dal ciclo di vita React. Questo obiettivo richiede un incarico di integrazione separato.

### Passaggio dalla revisione alla correzione

Il game designer può decidere piccoli interventi di presentazione o feedback coerenti con il gioco esistente, reversibili e verificabili. Documenta il motivo e il criterio di accettazione. Conserva gli scacchi tradizionali e il ciclo dei perk. Cambi al concept, regole centrali, precedenze aperte e nuovi perk richiedono una decisione dell’utente.

Dopo la revisione in sola lettura, per le correzioni autorizzate il thread principale assegna gli interventi agli specialisti con permessi effettivi di scrittura locale, preservando i profili di audit in sola lettura. Serializza le modifiche agli stessi file e le suite comuni. Il leader verifica ogni patch con regressioni e revisione indipendente prima della chiusura.
