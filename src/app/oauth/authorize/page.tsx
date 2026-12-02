import { headers } from "next/headers";
import { checkAuthorizeRequest, originFrom } from "@/lib/oauth";
import { ConsentScreen } from "@/components/auth/ConsentScreen";

export const dynamic = "force-dynamic";

/**
 * Souhlas s připojením Clauda (OAuth). Stránka je za běžným přihlášením
 * (AuthGate v layoutu), takže nejdřív se zadá heslo do aplikace.
 */
export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const check = checkAuthorizeRequest(params, originFrom(await headers()));

  // Stránka se vykresluje průběžně (streaming), takže chybu klientovi předáme odkazem, ne přesměrováním.
  if (!check.ok) return <ConsentScreen error={check.message} backUrl={check.redirectTo} />;

  const { request } = check;
  const fields: Record<string, string> = {
    response_type: "code",
    client_id: request.client.clientId,
    redirect_uri: request.redirectUri,
    code_challenge: request.codeChallenge,
    code_challenge_method: "S256",
    ...(request.state ? { state: request.state } : {}),
    ...(request.resource ? { resource: request.resource } : {}),
  };

  return (
    <ConsentScreen
      clientName={request.client.name}
      returnHost={new URL(request.redirectUri).host}
      fields={fields}
    />
  );
}
