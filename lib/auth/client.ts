"use client";

import { createAuthClient } from "better-auth/react";

/** Client d'autenticació del navegador. Va a `/api/auth/*` del mateix origen. */
export const authClient = createAuthClient();
