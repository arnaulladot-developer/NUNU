"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface BotigaContextValue {
  /** Identificadors de producte que la propietària ha marcat com a exhaurits. */
  exhaurits: string[];
  esExhaurit: (productId: string) => boolean;
}

const BotigaContext = createContext<BotigaContextValue | null>(null);

function esLlistaDeText(valor: unknown): valor is string[] {
  return Array.isArray(valor) && valor.every((element) => typeof element === "string");
}

/**
 * Estat de la botiga que decideix la propietària: quins productes estan
 * exhaurits. Les pàgines són estàtiques; aquesta llista es demana al servidor
 * un cop carregada la pàgina (`/api/exhaurits`), de manera que marcar un
 * producte no obligui a regenerar res. Només és la part visual: el servidor
 * ja rebutja un producte exhaurit en crear la comanda (`lib/comanda/preus.ts`).
 *
 * Si la petició falla, la botiga es mostra com si res no estigués exhaurit.
 */
export function BotigaProvider({ children }: { children: ReactNode }) {
  const [exhaurits, setExhaurits] = useState<string[]>([]);

  useEffect(() => {
    const controlador = new AbortController();
    fetch("/api/exhaurits", { signal: controlador.signal })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dades: unknown) => {
        const llista = (dades as { exhaurits?: unknown } | null)?.exhaurits;
        if (esLlistaDeText(llista)) setExhaurits(llista);
      })
      .catch(() => {
        // Sense xarxa o interrompuda en canviar de pàgina: es manté la llista buida.
      });
    return () => controlador.abort();
  }, []);

  const esExhaurit = useCallback(
    (productId: string) => exhaurits.includes(productId),
    [exhaurits],
  );

  const value = useMemo(() => ({ exhaurits, esExhaurit }), [exhaurits, esExhaurit]);

  return <BotigaContext.Provider value={value}>{children}</BotigaContext.Provider>;
}

export function useBotiga(): BotigaContextValue {
  const context = useContext(BotigaContext);
  if (!context) {
    throw new Error("useBotiga s'ha de fer servir dins de <BotigaProvider>.");
  }
  return context;
}
