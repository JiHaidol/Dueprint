# Dueprint

## Stack
- Node.js 24 (AutoRAG Agent requirement) — see `.nvmrc`
- Next.js (App Router) + TypeScript, API Routes as the backend
- Tailwind CSS + shadcn/ui
- `openai` npm package pointed at Qwen's OpenAI-compatible base URL
- No DB — React state, persisted to localStorage where needed

## Setup
```bash
nvm use            # Node 24
npm install
cp .env.example .env.local   # fill in QWEN_API_KEY
npm run dev
```

## Structure
- `src/lib/qwen.ts` — server-only Qwen client (OpenAI SDK + custom baseURL)
- `src/app/api/chat/route.ts` — `POST /api/chat` `{ messages }` → `{ message }`
- `src/app/page.tsx` — chat UI, history kept in localStorage
- `src/components/ui/` — shadcn/ui components (`npx shadcn@latest add <name>`)
