import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Les accions de servidor es proven amb la sessió, la base de dades i la
 * memòria cau simulades: el que es vol comprovar és l'ordre (sessió abans de
 * res) i que no s'escapa cap detall intern.
 */
const requereixSessio = vi.fn();
const executaCanviEstat = vi.fn();
const executaExhaurit = vi.fn();
const executaEstatSollicitud = vi.fn();
const executaEsborraSollicitud = vi.fn();
const revalidatePath = vi.fn();

class ErrorNoAutoritzatFals extends Error {}

vi.mock("@/lib/auth/sessio", () => ({
  requereixSessio: () => requereixSessio(),
  ErrorNoAutoritzat: ErrorNoAutoritzatFals,
}));
vi.mock("@/lib/auth", () => ({ auth: () => ({ api: { signOut: vi.fn() } }) }));
vi.mock("@/lib/db", () => ({ baseDeDades: () => ({ simulada: true }) }));
vi.mock("@/lib/comanda/accions-admin", () => ({
  executaCanviEstat: (...arguments_: unknown[]) => executaCanviEstat(...arguments_),
  executaExhaurit: (...arguments_: unknown[]) => executaExhaurit(...arguments_),
}));
vi.mock("@/lib/contacte/accions-admin", () => ({
  executaEstatSollicitud: (...arguments_: unknown[]) => executaEstatSollicitud(...arguments_),
  executaEsborraSollicitud: (...arguments_: unknown[]) => executaEsborraSollicitud(...arguments_),
}));
vi.mock("next/cache", () => ({ revalidatePath: (ruta: string) => revalidatePath(ruta) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const {
  canviaEstatAccio,
  estableixExhauritAccio,
  canviaEstatSollicitudAccio,
  esborraSollicitudAccio,
} = await import("./actions");

describe("accions del panell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("sense sessió no fa res i diu que cal tornar a entrar", async () => {
    requereixSessio.mockRejectedValue(new ErrorNoAutoritzatFals());

    expect(await canviaEstatAccio("NF-AAAAAAAA", "Enviat")).toMatchObject({
      ok: false,
      missatge: expect.stringContaining("Torna a entrar"),
    });
    expect(await estableixExhauritAccio("ram-terra", true)).toMatchObject({ ok: false });

    expect(executaCanviEstat).not.toHaveBeenCalled();
    expect(executaExhaurit).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("sense sessió no toca ni canvia ni esborra cap sol·licitud", async () => {
    requereixSessio.mockRejectedValue(new ErrorNoAutoritzatFals());

    expect(await canviaEstatSollicitudAccio(1, "gestionada")).toMatchObject({ ok: false });
    expect(await esborraSollicitudAccio(1)).toMatchObject({ ok: false });

    expect(executaEstatSollicitud).not.toHaveBeenCalled();
    expect(executaEsborraSollicitud).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("amb sessió, les accions de sol·licituds s'executen i refresquen el panell", async () => {
    requereixSessio.mockResolvedValue({ user: {} });
    executaEstatSollicitud.mockResolvedValue({ ok: true });
    executaEsborraSollicitud.mockResolvedValue({ ok: true });

    expect(await canviaEstatSollicitudAccio(7, "gestionada")).toEqual({ ok: true });
    expect(executaEstatSollicitud).toHaveBeenCalledWith(
      { simulada: true },
      { id: 7, estat: "gestionada" },
    );
    expect(await esborraSollicitudAccio(7)).toEqual({ ok: true });
    expect(executaEsborraSollicitud).toHaveBeenCalledWith({ simulada: true }, { id: 7 });
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
  });

  it("un error intern en una acció de sol·licituds no filtra el detall", async () => {
    requereixSessio.mockResolvedValue({ user: {} });
    executaEsborraSollicitud.mockRejectedValue(new Error("postgres://usuari:secret@host"));

    const resultat = await esborraSollicitudAccio(7);
    expect(resultat).toMatchObject({ ok: false });
    expect(JSON.stringify(resultat)).not.toContain("secret");
  });

  it("amb sessió executa l'acció i refresca el panell", async () => {
    requereixSessio.mockResolvedValue({ user: {} });
    executaCanviEstat.mockResolvedValue({ ok: true });

    expect(await canviaEstatAccio("NF-AAAAAAAA", "Enviat")).toEqual({ ok: true });
    expect(executaCanviEstat).toHaveBeenCalledWith(
      { simulada: true },
      { comandaId: "NF-AAAAAAAA", estat: "Enviat" },
    );
    expect(revalidatePath).toHaveBeenCalledWith("/admin");
  });

  it("no refresca el panell si l'acció no s'ha pogut fer", async () => {
    requereixSessio.mockResolvedValue({ user: {} });
    executaExhaurit.mockResolvedValue({ ok: false, missatge: "No és vàlid." });

    expect(await estableixExhauritAccio("inventat", true)).toEqual({ ok: false, missatge: "No és vàlid." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("no filtra el detall d'un error intern", async () => {
    requereixSessio.mockResolvedValue({ user: {} });
    executaCanviEstat.mockRejectedValue(new Error("connexió a postgres://usuari:secret@host refusada"));

    const resultat = await canviaEstatAccio("NF-AAAAAAAA", "Enviat");

    expect(resultat).toMatchObject({ ok: false });
    expect(JSON.stringify(resultat)).not.toContain("secret");
  });

  it("si falla la comprovació de la sessió (no és un «no autoritzat»), no executa res", async () => {
    requereixSessio.mockRejectedValue(new Error("la base de dades no respon"));

    expect(await canviaEstatAccio("NF-AAAAAAAA", "Enviat")).toMatchObject({ ok: false });
    expect(executaCanviEstat).not.toHaveBeenCalled();
  });
});
