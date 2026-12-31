const fs = require("node:fs");
const path = require("node:path");

const root = process.cwd();
const pagesDir = path.join(root, "pages");

for (const file of ["page.tsx", "layout.tsx", "globals.css"]) {
  if (!fs.existsSync(path.join(root, file))) {
    throw new Error(`Missing required root file: ${file}`);
  }
}

fs.mkdirSync(pagesDir, { recursive: true });

// The source page.tsx and logo/client files live in the repository root.
// After copying to pages/index.tsx, imports to those files must go up one level.
const pageSource = fs
  .readFileSync(path.join(root, "page.tsx"), "utf8")
  .replace(
    /from (['"])\.\/phromkhiri-school-logo\.jpeg\1/g,
    'from "../phromkhiri-school-logo.jpeg"'
  )
  .replace(
    /from (['"])\.\/walailak-pharmacy-logo\.png\1/g,
    'from "../walailak-pharmacy-logo.png"'
  )
  // The actual root client file is named Supabase.ts (capital S).
  .replace(
    /from (['"])\.\/Supabase\1/g,
    'from "../Supabase"'
  )
  // Also support the lowercase import if it is used in the source.
  .replace(
    /from (['"])\.\/supabase\1/g,
    'from "../supabase"'
  );

fs.writeFileSync(path.join(pagesDir, "index.tsx"), pageSource, "utf8");

fs.writeFileSync(
  path.join(pagesDir, "_app.tsx"),
  `import type { AppProps } from "next/app";\nimport "../globals.css";\n\nexport default function App({ Component, pageProps }: AppProps) {\n  return <Component {...pageProps} />;\n}\n`,
  "utf8"
);

fs.writeFileSync(
  path.join(pagesDir, "_document.tsx"),
  `import { Html, Head, Main, NextScript } from "next/document";\n\nexport default function Document() {\n  return (\n    <Html lang="th">\n      <Head>\n        <meta name="description" content="ระบบคัดกรองอาการและความปลอดภัยในการใช้ยาในโรงเรียน" />\n        <meta name="application-name" content="School MedSafe" />\n        <title>School MedSafe | ห้องพยาบาลออนไลน์</title>\n      </Head>\n      <body>\n        <Main />\n        <NextScript />\n      </body>\n    </Html>\n  );\n}\n`,
  "utf8"
);

console.log("School MedSafe: generated pages/ from root-level source files.");

// Copy the root-level assessment API into the generated Next.js API route.
const apiSource = path.join(root, "api-assessments.ts");
const apiTarget = path.join(pagesDir, "api");

if (!fs.existsSync(apiSource)) {
  throw new Error("Missing root API file: api-assessments.ts");
}

fs.mkdirSync(apiTarget, { recursive: true });

fs.copyFileSync(apiSource, path.join(apiTarget, "assessments.ts"));

// Generate the staff API route. Rewrite its root-relative server-client
// import because the generated route is located in pages/api/.
const staffApiSource = path.join(root, "api-staff.ts");

if (!fs.existsSync(staffApiSource)) {
  throw new Error("Missing root API file: api-staff.ts");
}

const staffApiCode = fs
  .readFileSync(staffApiSource, "utf8")
  .replace(
    /from (['"])\.\/supabase-server\1/g,
    'from "../../supabase-server"'
  );

fs.writeFileSync(path.join(apiTarget, "staff.ts"), staffApiCode, "utf8");

console.log("School MedSafe: generated assessment and staff APIs successfully.");
