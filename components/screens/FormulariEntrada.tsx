"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth/client";

const MISSATGES: Record<number, string> = {
  401: "El correu o la contrasenya no són correctes. Revisa'ls i torna-ho a provar.",
  429: "Has fet massa intents. Espera un minut i torna-ho a provar.",
};
const MISSATGE_GENERIC =
  "No s'ha pogut entrar. Torna-ho a provar d'aquí a una estona.";

/**
 * Entrada al panell de la propietària. Només valida que els camps no siguin
 * buits: qui decideix si el correu i la contrasenya són bons és el servidor, i
 * el missatge d'error no diu quin dels dos falla.
 */
export function FormulariEntrada() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enviant, setEnviant] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dades = new FormData(event.currentTarget);
    const correu = String(dades.get("correu") ?? "").trim();
    const contrasenya = String(dades.get("contrasenya") ?? "");

    setEnviant(true);
    setError(null);
    try {
      const { error: errorEntrada } = await authClient.signIn.email({
        email: correu,
        password: contrasenya,
      });
      if (errorEntrada) {
        setError(MISSATGES[errorEntrada.status] ?? MISSATGE_GENERIC);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError(MISSATGE_GENERIC);
    } finally {
      setEnviant(false);
    }
  }

  return (
    <section>
      <div className="contenidor">
        <div className="pagina-cap">
          <Image src="/assets/logo.jpg" alt="" width={72} height={72} className="admin-barra-logo" />
          <h1>Entra al panell</h1>
          <p>Zona privada de Nunu Flowers.</p>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {error && (
            <p className="admin-avis" role="alert">
              {error}
            </p>
          )}
          <div className="camp">
            <label htmlFor="correu">Correu</label>
            <input
              id="correu"
              name="correu"
              type="email"
              autoComplete="username"
              required
            />
          </div>
          <div className="camp">
            <label htmlFor="contrasenya">Contrasenya</label>
            <input
              id="contrasenya"
              name="contrasenya"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="boto boto-principal" disabled={enviant}>
            {enviant ? "Entrant…" : "Entrar"}
          </button>
        </form>

        <p>
          <Link href="/" className="enllac-fletxa">
            Tornar a la botiga
          </Link>
        </p>
      </div>
    </section>
  );
}
