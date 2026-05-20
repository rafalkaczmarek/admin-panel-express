# Project Guide & Rules for AI Agents

## Overview
This repository contains a backend REST API built with Node.js and **Express.js**. We use TypeScript and Prisma for database interactions with PostgreSQL.

## Development Commands
* **Install dependencies:** `npm install`
* **Start development server:** `npm run dev`
* **Run tests:** `npm run test`
* **Lint codebase:** `npm run lint`

## Architecture & Code Style Rules
* **Routing:** Keep routes strictly organized in `src/routes/`. Each route must map to a dedicated controller in `src/controllers/`.
* **Middlewares:** All Express error-handling middleware should live in `src/middlewares/error.ts`.
* **Validation:** Use `zod` for request body validation. Define validation schemas in `src/validators/`.
* **Database:** Never write raw SQL; always use the Prisma client. Always handle database errors gracefully using standard Express `next()` functions.
* **Async/Await:** All route handlers and asynchronous calls must utilize `async`/`await` and be wrapped in an async handler utility to prevent unhandled rejections.

## Workflow & Constraints
* **Evidence-First:** Before modifying any production endpoints, explain your execution plan and list the specific files you intend to alter.
* **Testing:** Ensure any new endpoints or features have unit tests in the `tests/` directory.
* **Handoff:** When finishing a complex feature or session, create or update a `handoff.md` file at the root summarizing the changes and remaining TODOs.
