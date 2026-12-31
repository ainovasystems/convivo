import { NextResponse } from "next/server";

/** Para que los enlaces de Hommie abran la app en el iPhone. Sin APPLE_TEAM_ID, 404. */
export const dynamic = "force-dynamic";

export function GET() {
  const team = process.env.APPLE_TEAM_ID;
  if (!team) return new NextResponse(null, { status: 404 });
  const paths = ["/auth/*", "/avisos*", "/mensajes*", "/anuncios*", "/contratos*", "/perfil*"];
  return NextResponse.json({
    applinks: { apps: [], details: [{ appIDs: [`${team}.es.hommie.app`], components: paths.map((path) => ({ "/": path })) }] },
  });
}
