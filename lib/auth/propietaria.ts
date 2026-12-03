import { eq } from "drizzle-orm";
import { z } from "zod";
import type { BaseDeDades } from "@/lib/db";
import { session } from "@/lib/db/auth-schema";
import { CONTRASENYA_MINIM, type Auth } from "./config";

/**
 * Alta i canvi de contrasenya de l'única usuària del panell. No hi ha registre
 * públic (`disableSignUp`): això és l'única manera de tenir-ne un compte, i la
 * fa servir l'script `scripts/crea-propietaria.mts`. La contrasenya no passa
 * per cap altre lloc.
 */

export class ErrorPropietaria extends Error {
  constructor(missatge: string) {
    super(missatge);
    this.name = "ErrorPropietaria";
  }
}

export type ResultatPropietaria = "creada" | "contrasenya-restablerta";

const esquemaDades = z.object({
  nom: z.string().trim().min(1, "Falta el nom.").max(100, "El nom és massa llarg."),
  correu: z.email("El correu no és vàlid.").max(254),
  contrasenya: z
    .string()
    .min(CONTRASENYA_MINIM, `La contrasenya ha de tenir ${CONTRASENYA_MINIM} caràcters o més.`)
    .max(128, "La contrasenya no pot passar dels 128 caràcters."),
});

export interface DadesPropietaria {
  nom: string;
  correu: string;
  contrasenya: string;
}

export async function creaOActualitzaPropietaria(
  auth: Auth,
  db: BaseDeDades,
  dades: DadesPropietaria,
): Promise<ResultatPropietaria> {
  const analitzat = esquemaDades.safeParse(dades);
  if (!analitzat.success) {
    throw new ErrorPropietaria(analitzat.error.issues.map((p) => p.message).join(" "));
  }
  const { nom, correu, contrasenya } = analitzat.data;

  const { internalAdapter, password } = await auth.$context;
  const existent = await internalAdapter.findUserByEmail(correu);

  if (!existent && (await internalAdapter.countTotalUsers()) > 0) {
    throw new ErrorPropietaria(
      "Ja hi ha un compte amb un altre correu. Aquesta web només en té un; usa el mateix correu per canviar-ne la contrasenya.",
    );
  }

  const hash = await password.hash(contrasenya);

  if (existent) {
    const comptes = await internalAdapter.findAccounts(existent.user.id);
    if (comptes.some((compte) => compte.providerId === "credential")) {
      await internalAdapter.updatePassword(existent.user.id, hash);
    } else {
      await internalAdapter.linkAccount({
        userId: existent.user.id,
        providerId: "credential",
        accountId: existent.user.id,
        password: hash,
      });
    }
    // Una contrasenya nova ha de tancar les sessions obertes amb l'antiga.
    await db.delete(session).where(eq(session.userId, existent.user.id));
    return "contrasenya-restablerta";
  }

  const usuari = await internalAdapter.createUser(
    { name: nom, email: correu, emailVerified: true },
    { method: "admin" },
  );
  await internalAdapter.linkAccount({
    userId: usuari.id,
    providerId: "credential",
    accountId: usuari.id,
    password: hash,
  });
  return "creada";
}
