import { describe, expect, it, vi } from "vitest";
import { ErrorCorreu, enviaCorreu } from "./resend";

const config = { clau: "re_clau_de_prova", remitent: "Nunu Flowers <onboarding@resend.dev>" };
const correu = {
  a: "nunuflowersboutique@gmail.com",
  assumpte: "Sol·licitud de casament des de la web",
  text: "Detalls privats del client: Carrer Major 1",
  respondreA: "marta@example.com",
};

function resposta(cos: unknown, estat = 200): Response {
  return new Response(typeof cos === "string" ? cos : JSON.stringify(cos), { status: estat });
}

describe("enviaCorreu", () => {
  it("envia el correu a l'API de Resend amb la clau, el remitent i la resposta al client", async () => {
    const peticio = vi.fn(async () => resposta({ id: "49a3999c-0ce1-4ea6-ab68-afcd6dc2e794" }));
    const id = await enviaCorreu(correu, { ...config, peticio: peticio as unknown as typeof fetch });

    expect(id).toBe("49a3999c-0ce1-4ea6-ab68-afcd6dc2e794");
    const [adreca, opcions] = peticio.mock.calls[0] as unknown as [string, RequestInit];
    expect(adreca).toBe("https://api.resend.com/emails");
    expect(opcions.method).toBe("POST");
    expect((opcions.headers as Record<string, string>).Authorization).toBe("Bearer re_clau_de_prova");
    expect(JSON.parse(opcions.body as string)).toEqual({
      from: config.remitent,
      to: [correu.a],
      subject: correu.assumpte,
      text: correu.text,
      reply_to: "marta@example.com",
    });
  });

  it("no envia reply_to si no n'hi ha", async () => {
    const peticio = vi.fn(async () => resposta({ id: "x" }));
    await enviaCorreu({ ...correu, respondreA: undefined }, { ...config, peticio: peticio as unknown as typeof fetch });
    const [, opcions] = peticio.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(opcions.body as string)).not.toHaveProperty("reply_to");
  });

  it("amb un error de Resend, llança l'estat i el tipus, però mai el contingut del correu ni la clau", async () => {
    const peticio = vi.fn(async () =>
      resposta({ name: "validation_error", message: "You can only send testing emails to your own email address" }, 403),
    );
    const error = await enviaCorreu(correu, { ...config, peticio: peticio as unknown as typeof fetch }).catch((e) => e);

    expect(error).toBeInstanceOf(ErrorCorreu);
    expect(error.message).toBe("Resend ha respost 403 (validation_error).");
    expect(error.message).not.toContain("Carrer Major");
    expect(error.message).not.toContain("re_clau");
  });

  it("amb un error sense JSON, només diu l'estat", async () => {
    const peticio = vi.fn(async () => resposta("<html>Bad gateway</html>", 502));
    await expect(
      enviaCorreu(correu, { ...config, peticio: peticio as unknown as typeof fetch }),
    ).rejects.toThrow("Resend ha respost 502.");
  });

  it("si no hi ha xarxa, llança un ErrorCorreu", async () => {
    const peticio = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(
      enviaCorreu(correu, { ...config, peticio: peticio as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(ErrorCorreu);
  });

  it("si Resend respon bé però sense identificador, ho tracta com un error", async () => {
    const peticio = vi.fn(async () => resposta({}));
    await expect(
      enviaCorreu(correu, { ...config, peticio: peticio as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(ErrorCorreu);
  });
});
