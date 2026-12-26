import { createSign } from "node:crypto";

export type StudentSheetRow = {
  nis: string;
  payment_date: string;
  academic_year: string;
  user_serial: string;
  user_name: string;
  user_phone: string;
  birth_date: string | null;
  email: string;
  grade: string | null;
  npsn: string;
  school_name: string | null;
  rombel_name: string | null;
  parents_name: string | null;
  parents_phone: string | null;
  agent_name: string | null;
  payment_method: string | null;
  status: string;
  branch_name: string | null;
  created_at: string;
  operator_email: string | null;
  level: string | null;
};

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function base64Url(input: string | Buffer) {
  return Buffer.from(input)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function getSheetsConfig() {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replaceAll("\\n", "\n");
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const tabName = process.env.GOOGLE_SHEET_TAB_NAME;

  if (!clientEmail || !privateKey || !spreadsheetId || !tabName) {
    return null;
  }

  return { clientEmail, privateKey, spreadsheetId, tabName };
}

function tabRange(tabName: string, range: string) {
  return encodeURIComponent(`'${tabName.replaceAll("'", "''")}'!${range}`);
}

function studentSheetValues(row: StudentSheetRow) {
  return [
    row.nis,
    row.payment_date,
    row.academic_year,
    row.user_serial,
    row.user_name,
    row.user_phone,
    row.birth_date ?? "",
    row.email,
    row.grade ?? "",
    row.npsn,
    row.school_name ?? "",
    row.rombel_name ?? "",
    row.parents_name ?? "",
    row.parents_phone ?? "",
    row.agent_name ?? "",
    row.payment_method ?? "",
    row.status,
    row.branch_name ?? "",
    row.created_at,
    row.operator_email ?? "",
    row.level ?? "",
  ];
}

async function getGoogleAccessToken(clientEmail: string, privateKey: string) {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.token;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: clientEmail,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };
  const unsignedToken = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const signature = createSign("RSA-SHA256").update(unsignedToken).sign(privateKey);
  const assertion = `${unsignedToken}.${base64Url(signature)}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!response.ok) {
    throw new Error(`Google auth failed: ${response.status} ${await response.text()}`);
  }

  const result = (await response.json()) as { access_token: string; expires_in: number };
  cachedAccessToken = {
    token: result.access_token,
    expiresAt: Date.now() + result.expires_in * 1000,
  };

  return result.access_token;
}

export async function upsertStudentToSheet(row: StudentSheetRow) {
  const result = await upsertStudentsToSheet([row]);
  return { skipped: result.skipped };
}

const sheetWriteChunkSize = 500;

function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

/**
 * Writes many student rows with one lookup of column A: rows whose NIS already
 * exists are overwritten in place, the rest are appended. Writes go out in
 * chunks so a large resync stays within the Sheets API request limits.
 */
export async function upsertStudentsToSheet(rows: StudentSheetRow[]) {
  const config = getSheetsConfig();

  if (!config) {
    return { skipped: true, updated: 0, appended: 0 };
  }

  if (!rows.length) {
    return { skipped: false, updated: 0, appended: 0 };
  }

  const accessToken = await getGoogleAccessToken(config.clientEmail, config.privateKey);
  const lookupUrl = new URL(
    `https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}/values/${tabRange(config.tabName, "A:A")}`,
  );
  const lookupResponse = await fetch(lookupUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!lookupResponse.ok) {
    throw new Error(`Google Sheets lookup failed: ${lookupResponse.status} ${await lookupResponse.text()}`);
  }

  const lookupResult = (await lookupResponse.json()) as { values?: string[][] };
  const rowNumberByNis = new Map<string, number>();
  (lookupResult.values ?? []).forEach((value, index) => {
    const nis = value[0];
    if (nis && !rowNumberByNis.has(nis)) {
      rowNumberByNis.set(nis, index + 1);
    }
  });

  const uniqueRows = [...new Map(rows.map((row) => [row.nis, row])).values()];
  const existingRows = uniqueRows.filter((row) => rowNumberByNis.has(row.nis));
  const newRows = uniqueRows.filter((row) => !rowNumberByNis.has(row.nis));
  const quotedTab = `'${config.tabName.replaceAll("'", "''")}'`;

  for (const rowsChunk of chunk(existingRows, sheetWriteChunkSize)) {
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}/values:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          valueInputOption: "USER_ENTERED",
          data: rowsChunk.map((row) => {
            const rowNumber = rowNumberByNis.get(row.nis);
            return {
              range: `${quotedTab}!A${rowNumber}:U${rowNumber}`,
              values: [studentSheetValues(row)],
            };
          }),
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Google Sheets update failed: ${response.status} ${await response.text()}`);
    }
  }

  for (const rowsChunk of chunk(newRows, sheetWriteChunkSize)) {
    const appendUrl = new URL(
      `https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}/values/${tabRange(config.tabName, "A:Z")}:append`,
    );
    appendUrl.searchParams.set("valueInputOption", "USER_ENTERED");
    appendUrl.searchParams.set("insertDataOption", "INSERT_ROWS");

    const response = await fetch(appendUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ values: rowsChunk.map(studentSheetValues) }),
    });

    if (!response.ok) {
      throw new Error(`Google Sheets append failed: ${response.status} ${await response.text()}`);
    }
  }

  return { skipped: false, updated: existingRows.length, appended: newRows.length };
}
