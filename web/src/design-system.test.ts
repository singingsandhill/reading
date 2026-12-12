import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

/**
 * 디자인 시스템(design-system/) 적용 규칙을 코드에서 지키는지 검사한다.
 * 화면 코드를 고칠 때마다 규칙이 다시 깨지지 않게 하는 안전망이고, 규칙의 출처는 design-system/README.md와 tokens.json이다.
 */

const webSrc = import.meta.dirname;
const root = path.resolve(webSrc, '..', '..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

interface Source {
  file: string;
  ext: string;
  /** 주석을 지운 본문(줄 번호는 그대로). */
  code: string;
}

/** 블록 주석과 줄 주석을 지운다. 줄 번호가 밀리지 않게 줄바꿈은 남기고, URL의 콜론 두 슬래시는 건드리지 않는다. */
function stripComments(text: string, ext: string): string {
  const block = text.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
  if (ext === '.css') return block;
  return block.replace(/(^|[\s;{}()])\/\/[^\n]*/g, (_match, lead: string) => lead);
}

function collect(dir: string, out: Source[] = []): Source[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (/\.(tsx?|css)$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      const ext = path.extname(entry.name);
      out.push({ file: path.relative(root, full), ext, code: stripComments(fs.readFileSync(full, 'utf8'), ext) });
    }
  }
  return out;
}

const sources = collect(webSrc);
const codeFiles = sources.filter((source) => source.ext !== '.css');
const cssFiles = sources.filter((source) => source.ext === '.css');

/** 패턴에 걸리는 곳을 `파일:줄 일치 문구`로 모은다. 패턴은 g 플래그가 필요하다. */
function find(pattern: RegExp, files: Source[]): string[] {
  const found: string[] = [];
  for (const { file, code } of files) {
    code.split('\n').forEach((line, index) => {
      for (const match of line.matchAll(pattern)) found.push(`${file}:${index + 1} ${match[0]}`);
    });
  }
  return found;
}

function expectNone(found: string[], rule: string) {
  assert.deepEqual(found, [], `${rule}\n  ${found.slice(0, 25).join('\n  ')}${found.length > 25 ? `\n  … 외 ${found.length - 25}곳` : ''}`);
}

interface TypeStyle {
  name: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: number;
}

const tokens = JSON.parse(read('design-system/tokens.json')) as {
  color: { tokens: { name: string }[] };
  spacing: { tokens: { name: string }[] };
  type: { families: { serif: string; sans: string }; groups: { styles: TypeStyle[] }[] };
};
const styles = read('web/src/styles.css');

// ---------------------------------------------------------------- 연결

test('styles.css가 design-system/tokens.css를 불러온다', () => {
  assert.match(styles, /@import\s+['"]\.\.\/\.\.\/design-system\/tokens\.css['"]/);
});

test('토큰 이름마다 Tailwind 색·간격 이름이 이어져 있다(토큰이 늘면 여기서 알게 된다)', () => {
  const missing: string[] = [];
  for (const { name } of tokens.color.tokens) if (!styles.includes(`--color-${name}: var(--${name})`)) missing.push(`--color-${name}`);
  for (const { name } of tokens.spacing.tokens) if (!styles.includes(`--spacing-${name}: var(--${name})`)) missing.push(`--spacing-${name}`);
  assert.deepEqual(missing, [], 'tokens.json의 토큰이 styles.css @theme에 없어요');
});

test('글꼴 스택은 디자인 시스템의 스택을 그대로 포함한다(자체 호스팅 가변 글꼴 이름만 앞에 더한다)', () => {
  assert.ok(styles.includes(tokens.type.families.sans), 'sans 스택이 tokens.json과 달라요');
  assert.ok(styles.includes(tokens.type.families.serif), 'serif 스택이 tokens.json과 달라요');
});

test('버튼·태그·탭·입력칸의 글자 서식이 tokens.json의 label·heading·body와 같다', () => {
  const styleOf = (name: string): TypeStyle => {
    const found = tokens.type.groups.flatMap((group) => group.styles).find((style) => style.name === name);
    assert.ok(found, `tokens.json에 ${name} 서식이 없어요`);
    return found;
  };
  const shorthand = (style: TypeStyle, family: 'sans' | 'serif') => `font: ${style.fontWeight} ${style.fontSize}/${style.lineHeight} var(--font-${family})`;
  assert.ok(styles.includes(shorthand(styleOf('label'), 'sans')), '.btn·.tag의 글자가 label과 달라요');
  assert.ok(styles.includes(shorthand(styleOf('heading'), 'serif')), '.tab의 글자가 heading과 달라요');
  assert.ok(styles.includes(shorthand(styleOf('body'), 'sans')), '.input의 글자가 body와 달라요');
});

test('Docker 이미지 빌드가 design-system/ 을 복사한다', () => {
  assert.match(read('Dockerfile'), /^COPY design-system \.\/design-system$/m);
  assert.doesNotMatch(read('.dockerignore'), /^\/?design-system\/?$/m);
});

// ---------------------------------------------------------------- 색

test('색은 디자인 시스템 토큰 이름만 쓴다(옛 이름·기본 팔레트 금지)', () => {
  const oldColor =
    /(?<![\w-])(?:text|bg|border|ring|outline|fill|stroke|divide|accent|decoration|placeholder|caret|from|via|to)-(?:ink-soft|grid(?:-[a-z]+)?|danger|white|black|marker-[a-z]+|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})(?![\w-])/g;
  expectNone(find(oldColor, codeFiles), '디자인 시스템에 없는 색 이름이에요');
  expectNone(find(/var\(--color-(?:grid|marker|ink-soft|danger)[\w-]*\)/g, [...codeFiles, ...cssFiles]), '옛 색 변수를 쓰고 있어요');
});

test('원색(hex) 값을 코드에 직접 쓰지 않는다', () => {
  expectNone(find(/(?<=["'`(\s:])#[0-9a-fA-F]{3,8}(?![\w-])/g, [...codeFiles, ...cssFiles]), 'hex 색은 토큰(var(--…))으로 써요');
});

test('책마다 다른 형광펜 색(markerFor·--marker)을 더 쓰지 않는다', () => {
  expectNone(find(/\b(?:markerFor|markerStyle|MARKERS)\b|--marker\b|className=["'`][^"'`]*(?<![\w-])marker(?![\w-])/g, [...codeFiles, ...cssFiles]), '책 색 형광펜은 금색 하나(.mark)로 바꿨어요');
});

// ---------------------------------------------------------------- 간격

test('간격(padding·margin·gap)은 space-2/4/6/8 토큰만 쓴다', () => {
  const spacing =
    /(?<![\w-])-?(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(?:(?!0(?![\w.-]))\d[\w.]*|\[[^\]\s]+\]|space-(?![2468](?![\w.]))[\w.]*)(?![\w-])/g;
  expectNone(find(spacing, codeFiles), '허용되지 않는 간격 값이에요(space-2/4/6/8만)');
});

// ---------------------------------------------------------------- 모양·깊이

test('그림자·그라디언트·흐림 효과를 쓰지 않는다', () => {
  const utility =
    /(?<![\w-])(?:shadow(?:-[\w[\]/.-]+)?|drop-shadow(?:-[\w-]+)?|backdrop-[\w-]+|blur(?:-[\w-]+)?|bg-gradient-[\w-]+|bg-linear-[\w[\]-]+|bg-radial[\w-]*|bg-conic[\w-]*)(?![\w-])/g;
  expectNone(find(utility, codeFiles), '그림자·그라디언트·흐림은 디자인 시스템이 금지해요');
  const css = /(?:linear|radial|conic)-gradient\(|box-shadow\s*:|drop-shadow\(|backdrop-filter\s*:|filter\s*:\s*blur/g;
  expectNone(find(css, cssFiles), 'CSS에도 그림자·그라디언트·흐림이 없어야 해요');
});

test('모서리는 radius-sm/md/lg만 쓴다(둥근 알약·임의 값 금지)', () => {
  expectNone(find(/(?<![\w-])rounded-(?:full|xl|2xl|3xl|control)(?![\w-])|(?<![\w-])rounded-\[/g, codeFiles), 'rounded-sm·md·lg만 써요');
});

test('테두리는 1px(기본) 또는 상태 표시용 2px만 쓴다', () => {
  expectNone(find(/(?<![\w-])border(?:-[tblrxyse])?-(?:3|4|8|\[[^\]]+\])(?![\w-])/g, codeFiles), '임의 굵기 테두리는 쓰지 않아요');
});

// ---------------------------------------------------------------- 글자

test('글자 크기·굵기·줄 간격은 디자인 시스템의 서식 클래스로만 정한다', () => {
  const type =
    /(?<![\w-])(?:text-(?:xs|sm|base|lg|xl|[2-9]xl|\[[^\]]+\])|font-(?:bold|semibold|extrabold|black|thin|extralight|light|serif|sans)|leading-[\w[\].-]+|tracking-[\w[\].-]+)(?![\w-])/g;
  expectNone(find(type, codeFiles), 'display·title·heading·body·label·caption 클래스를 써요(sans는 400/500만)');
});

// ---------------------------------------------------------------- 문구

test('화면 문구에 느낌표·이모지·굽은 따옴표가 없다', () => {
  expectNone(find(/[가-힣A-Za-z0-9)\]]!(?!=)/g, codeFiles.filter((source) => /[가-힣]/.test(source.code))), '느낌표는 쓰지 않아요');
  expectNone(find(/\p{So}/gu, codeFiles), '이모지·기호 문자는 쓰지 않아요(얇은 선 아이콘이나 글자로)');
  expectNone(find(/[“”‘’]/g, codeFiles), '인용은 「 」, 책 제목은 『 』');
});
