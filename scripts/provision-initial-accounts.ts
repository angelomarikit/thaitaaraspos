/**
 * Provision initial live accounts through the local dev API route.
 *
 *   $env:POS_PROVISION_SECRET='...'
 *   $env:POS_ADMIN_PASSWORD='...'
 *   $env:POS_STAFF_PASSWORD='...'
 *   npx tsx scripts/provision-initial-accounts.ts
 */

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set.`);
  return value;
}

async function main() {
  const secret = required("POS_PROVISION_SECRET");
  const adminPassword = required("POS_ADMIN_PASSWORD");
  const staffPassword = required("POS_STAFF_PASSWORD");
  const port = process.env.PORT ?? "3000";
  const response = await fetch(`http://localhost:${port}/api/pos/provision-initial`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-pos-provision-secret": secret,
    },
    body: JSON.stringify({ adminPassword, staffPassword }),
  });
  const payload = (await response.json()) as { ok?: boolean; created?: string[]; error?: string };
  if (!response.ok || !payload.ok) {
    throw new Error(payload.error ?? `Provisioning failed with status ${response.status}.`);
  }
  console.log("Live accounts are ready:");
  for (const line of payload.created ?? []) console.log(`- ${line}`);
  console.log("Passwords were not printed.");
}

main().catch((cause) => {
  console.error(cause instanceof Error ? cause.message : cause);
  process.exit(1);
});