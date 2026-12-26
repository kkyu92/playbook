import fs from "fs";
import path from "path";
import readline from "readline";
import { CATEGORIES } from "./lib/categories.mjs";
import { isMain } from "./lib/is-main.mjs";
import { fitSlugLength } from "./lib/slug-length.mjs";

// cycle 1881: 제목·설명을 따옴표 처리 없이 "${title}" 로 넣어, 제목에 " 나 \ 가 있으면 YAML 이 깨졌다.
// 깨진 파일 하나가 validate-content·lint-content 전체를 멈춘다. JSON 문자열은 YAML 큰따옴표 스칼라로 그대로 유효하다.
const q = (s) => JSON.stringify(s);

// 날짜는 KST. toISOString() 은 UTC 라 한국 시간 00:00~08:59 에 만든 글이 전날로 찍혔다.
export function kstToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}

export function slugify(title) {
  return fitSlugLength(title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, ""));
}

export function buildEntry({ category, title, description, type, today }) {
  const frontmatter = [
    "---",
    `title: ${q(title)}`,
    `category: ${category}`,
    `date: ${q(today)}`,
    `tags: []`,
    `confidence: 1`,
    `connections: []`,
    `status: draft`,
    `description: ${q(description || title)}`,
    `type: ${type}`,
    "---",
  ].join("\n");

  return type === "til"
    ? `${frontmatter}\n\n## TIL\n\n오늘 배운 것을 여기에 적으세요.\n`
    : `${frontmatter}\n\n## 핵심 개념\n\n여기에 핵심 개념을 정리하세요.\n\n## 왜 중요한가\n\n이 개념이 왜 중요한지 설명하세요.\n\n## 실전 적용\n\n실제로 어떻게 사용하는지 예시를 들어보세요.\n\n## 한계 / 주의점\n\n알려진 한계나 주의할 점을 기록하세요.\n`;
}

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

  console.log("\n📝 새 위키 엔트리 생성\n");

  console.log("카테고리:");
  CATEGORIES.forEach((c, i) => console.log(`  ${i + 1}. ${c}`));
  const catIndex = parseInt(await ask("\n번호 선택: ")) - 1;
  const category = CATEGORIES[catIndex];
  if (!category) {
    console.error("❌ 잘못된 카테고리");
    process.exit(1);
  }

  const title = (await ask("제목: ")).trim();
  if (!title) {
    console.error("❌ 제목을 입력하세요");
    process.exit(1);
  }

  const description = (await ask("한줄 설명: ")).trim();

  const typeAnswer = await ask("타입 (entry/til) [entry]: ");
  const type = typeAnswer.trim() === "til" ? "til" : "entry";

  const slug = slugify(title);
  if (!slug) {
    console.error("❌ 제목에서 파일 이름을 만들 수 없습니다 (영문·숫자·한글이 하나도 없음)");
    process.exit(1);
  }

  const contentDir = type === "til"
    ? path.join(process.cwd(), "content", "til")
    : path.join(process.cwd(), "content", category);

  fs.mkdirSync(contentDir, { recursive: true });

  const filePath = path.join(contentDir, `${slug}.mdx`);

  if (fs.existsSync(filePath)) {
    console.error(`❌ 파일이 이미 존재합니다: ${filePath}`);
    process.exit(1);
  }

  fs.writeFileSync(filePath, buildEntry({ category, title, description, type, today: kstToday() }));
  console.log(`\n✅ 생성됨: ${path.relative(process.cwd(), filePath)}`);
  console.log(`   편집: code ${path.relative(process.cwd(), filePath)}\n`);

  rl.close();
}

if (isMain(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
