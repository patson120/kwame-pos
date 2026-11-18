import { PrismaClient } from "@prisma/client";

/**
 * Client Prisma partagé — socle technique (Phase 1).
 *
 * Un seul client est instancié par processus : en développement, Next.js
 * recharge les modules à chaud et créerait sinon une nouvelle connexion à
 * PostgreSQL à chaque rechargement, jusqu'à saturer le serveur embarqué
 * (`.pg/`, cluster `.pgdata/`).
 *
 * En production, le client est conservé dans le global pour être partagé par
 * les Server Actions, les Route Handlers et les Server Components d'un même
 * processus Node.
 *
 * Ce module est **exclusivement Node.js** : il ne doit jamais être importé
 * depuis le middleware (`src/middleware.ts`), qui s'exécute en Edge Runtime.
 */

/** Espace de noms global du client Prisma (évite les collisions de nom). */
const globalForPrisma = globalThis as unknown as {
  kwamePrismaClient?: PrismaClient;
};

/** Client Prisma partagé par l'application. */
export const prisma: PrismaClient =
  globalForPrisma.kwamePrismaClient ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.kwamePrismaClient = prisma;
}
