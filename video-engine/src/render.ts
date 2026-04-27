import {bundle} from '@remotion/bundler';
import {getCompositions, renderMedia} from '@remotion/renderer';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {
  DEFAULT_OUTPUT_DIR,
  DEFAULT_RENDER_CONFIG,
  SUPPORTED_FPS_VALUES,
  SUPPORTED_FORMATS,
  formatToCodec,
  isSupportedFps,
  isOutputFormat,
  type OutputFormat,
  type RenderCliOptions,
  type RenderOverrides,
} from './config';

type RawCliValue = string | boolean;

const printUsage = (): void => {
  console.log(`
Видео-движок Remotion + FFmpeg

Команды:
  node dist/render.js --input=Video.tsx --format=mp4
  node dist/render.js --input=Video.tsx --format=webm --fps=30 --duration=5 --width=1920 --height=1080
  node dist/render.js --input=src/compositions/Video.tsx --format=mov --props='{"title":"Готовый ролик"}'

Параметры:
  --input         TSX-файл Remotion-компонента
  --format        mp4, webm или mov
  --output        путь итогового файла
  --composition   id композиции, если в bundle несколько композиций
  --props         JSON-объект динамических props
  --props-file    путь к JSON-файлу с props
  --fps           кадров в секунду
  --duration      длительность в секундах
  --width         ширина видео
  --height        высота видео
  --concurrency   количество параллельных потоков рендера
`);
};

const fail = (message: string): never => {
  throw new Error(message);
};

const parseArgs = (argv: string[]): Record<string, RawCliValue> => {
  const result: Record<string, RawCliValue> = {};

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (!token.startsWith('--')) {
      continue;
    }

    const normalized = token.slice(2);
    const separatorIndex = normalized.indexOf('=');

    if (separatorIndex >= 0) {
      const key = normalized.slice(0, separatorIndex);
      const value = normalized.slice(separatorIndex + 1);
      result[key] = value;
      continue;
    }

    const next = argv[index + 1];
    if (next && !next.startsWith('--')) {
      result[normalized] = next;
      index += 1;
    } else {
      result[normalized] = true;
    }
  }

  return result;
};

const readNumber = (
  raw: Record<string, RawCliValue>,
  key: keyof RenderOverrides | 'concurrency',
): number | undefined => {
  const value = raw[key];

  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'string' || value.trim() === '') {
    fail(`Параметр --${key} должен быть числом.`);
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    fail(`Параметр --${key} должен быть положительным числом.`);
  }

  return parsed;
};

const readFps = (raw: Record<string, RawCliValue>): number | undefined => {
  const fps = readNumber(raw, 'fps');

  if (fps === undefined) {
    return undefined;
  }

  if (!Number.isInteger(fps) || !isSupportedFps(fps)) {
    fail(`Параметр --fps должен быть одним из значений: ${SUPPORTED_FPS_VALUES.join(', ')}.`);
  }

  return fps;
};

const readString = (raw: Record<string, RawCliValue>, key: string): string | undefined => {
  const value = raw[key];

  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== 'string' || value.trim() === '') {
    fail(`Параметр --${key} должен содержать значение.`);
  }

  return value as string;
};

const toPercent = (progress: number): number => {
  return Math.max(0, Math.min(100, Math.round(progress <= 1 ? progress * 100 : progress)));
};

const readJsonObject = (value: string, source: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(value);

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      fail(`${source} должен быть JSON-объектом.`);
    }

    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof Error && error.message.includes('JSON-объектом')) {
      throw error;
    }

    return fail(`Не удалось разобрать ${source}: ${(error as Error).message}`);
  }
};

const readProps = (raw: Record<string, RawCliValue>): {props?: Record<string, unknown>; propsFile?: string} => {
  const inlineProps = readString(raw, 'props');
  const propsFile = readString(raw, 'props-file');

  if (inlineProps && propsFile) {
    fail('Используйте только один источник props: --props или --props-file.');
  }

  if (inlineProps) {
    return {props: readJsonObject(inlineProps, '--props')};
  }

  if (!propsFile) {
    return {};
  }

  const propsFilePath = path.resolve(process.cwd(), propsFile);

  if (!fs.existsSync(propsFilePath)) {
    fail(`Файл props не найден: ${propsFilePath}`);
  }

  const fileContent = fs.readFileSync(propsFilePath, 'utf8');
  return {
    props: readJsonObject(fileContent, `файл ${propsFilePath}`),
    propsFile: propsFilePath,
  };
};

const parseCliOptions = (): RenderCliOptions => {
  const raw = parseArgs(process.argv.slice(2));

  if (raw.help === true || raw.h === true) {
    printUsage();
    process.exit(0);
  }

  const input = readString(raw, 'input') ?? 'Video.tsx';
  const requestedFormat = (readString(raw, 'format') ?? 'mp4').toLowerCase();

  if (!isOutputFormat(requestedFormat)) {
    fail(`Неверный формат "${requestedFormat}". Доступны: ${SUPPORTED_FORMATS.join(', ')}.`);
  }
  const format = requestedFormat as OutputFormat;

  const {props, propsFile} = readProps(raw);

  return {
    input,
    format,
    output: readString(raw, 'output'),
    composition: readString(raw, 'composition'),
    props,
    propsFile,
    fps: readFps(raw),
    duration: readNumber(raw, 'duration'),
    width: readNumber(raw, 'width'),
    height: readNumber(raw, 'height'),
    concurrency: readNumber(raw, 'concurrency'),
  };
};

const resolveInputPath = (input: string): string => {
  const candidates = [
    path.resolve(process.cwd(), input),
    path.resolve(process.cwd(), 'src', 'compositions', input),
  ];

  const matched = candidates.find((candidate) => fs.existsSync(candidate));

  if (matched === undefined) {
    return fail(`TSX-файл не найден: ${input}`);
  }
  const inputPath: string = matched;

  const extension = path.extname(inputPath).toLowerCase();
  if (!['.tsx', '.ts', '.txt'].includes(extension)) {
    fail(`Входной файл должен быть .tsx, .ts или .txt: ${inputPath}`);
  }

  return inputPath;
};

const ensureFfmpegAvailable = (): void => {
  const result = spawnSync('ffmpeg', ['-version'], {stdio: 'ignore'});

  if (result.error || result.status !== 0) {
    fail(
      'FFmpeg не найден. Установите FFmpeg и добавьте ffmpeg.exe в PATH, затем перезапустите терминал.',
    );
  }
};

const getRemotionCacheDirectory = (): string => {
  const cacheDirectory = path.resolve(process.cwd(), '.cache', 'remotion');
  fs.mkdirSync(cacheDirectory, {recursive: true});
  return cacheDirectory;
};

const prepareInputForBundle = (inputPath: string): string => {
  const extension = path.extname(inputPath).toLowerCase();

  if (extension !== '.txt') {
    return inputPath;
  }

  const cacheDirectory = getRemotionCacheDirectory();
  const source = fs.readFileSync(inputPath, 'utf8');
  const hash = createHash('sha256')
    .update(inputPath)
    .update(source)
    .digest('hex')
    .slice(0, 16);
  const convertedPath = path.join(cacheDirectory, `txt-input-${hash}.tsx`);
  const previous = fs.existsSync(convertedPath) ? fs.readFileSync(convertedPath, 'utf8') : null;

  if (previous !== source) {
    fs.writeFileSync(convertedPath, source, 'utf8');
  }

  return convertedPath;
};

const toImportPath = (fromDirectory: string, targetFile: string): string => {
  const parsed = path.parse(targetFile);
  const withoutExtension = path.join(parsed.dir, parsed.name);
  const relativePath = path.relative(fromDirectory, withoutExtension);
  let relative = relativePath.replaceAll(path.sep, '/');

  if (path.isAbsolute(relativePath) || /^[A-Za-z]:\//.test(relative)) {
    return withoutExtension.replaceAll(path.sep, '/');
  }

  if (!relative.startsWith('.')) {
    relative = `./${relative}`;
  }

  return relative;
};

const createGeneratedEntry = (inputPath: string, options: RenderCliOptions): string => {
  const cacheDirectory = getRemotionCacheDirectory();

  const hash = createHash('sha256')
    .update(inputPath)
    .update(JSON.stringify({
      fps: options.fps,
      duration: options.duration,
      width: options.width,
      height: options.height,
      props: options.props,
    }))
    .digest('hex')
    .slice(0, 16);

  const entryPath = path.join(cacheDirectory, `entry-${hash}.tsx`);
  const importPath = toImportPath(cacheDirectory, inputPath);
  const overrides = {
    fps: options.fps,
    duration: options.duration,
    width: options.width,
    height: options.height,
    props: options.props ?? {},
  };

  const content = `import React from 'react';
import {Composition, registerRoot} from 'remotion';
import * as InputModule from ${JSON.stringify(importPath)};

const moduleRecord = InputModule as Record<string, unknown>;
const Component = (moduleRecord.default ?? moduleRecord.Video ?? moduleRecord.Composition) as React.ComponentType<Record<string, unknown>> | undefined;
const sourceConfig = (moduleRecord.compositionConfig ?? {}) as {
  id?: string;
  fps?: number;
  durationInSeconds?: number;
  durationInFrames?: number;
  width?: number;
  height?: number;
  defaultProps?: Record<string, unknown>;
};
const overrides = ${JSON.stringify(overrides, null, 2)} as {
  fps?: number;
  duration?: number;
  width?: number;
  height?: number;
  props: Record<string, unknown>;
};

if (!Component) {
  throw new Error('В TSX-файле должен быть default export, Video export или Composition export с React-компонентом.');
}

const fps = overrides.fps ?? sourceConfig.fps ?? ${DEFAULT_RENDER_CONFIG.fps};
const durationInFrames = overrides.duration
  ? Math.max(1, Math.round(overrides.duration * fps))
  : sourceConfig.durationInSeconds
    ? Math.max(1, Math.round(sourceConfig.durationInSeconds * fps))
  : sourceConfig.durationInFrames ?? ${DEFAULT_RENDER_CONFIG.durationInFrames};
const width = overrides.width ?? sourceConfig.width ?? ${DEFAULT_RENDER_CONFIG.width};
const height = overrides.height ?? sourceConfig.height ?? ${DEFAULT_RENDER_CONFIG.height};
const defaultProps = {
  ...(sourceConfig.defaultProps ?? {}),
  ...overrides.props,
};

const RemotionGeneratedRoot: React.FC = () => (
  <Composition
    id={sourceConfig.id ?? 'Video'}
    component={Component}
    durationInFrames={durationInFrames}
    fps={fps}
    width={width}
    height={height}
    defaultProps={defaultProps}
  />
);

registerRoot(RemotionGeneratedRoot);
`;

  const previous = fs.existsSync(entryPath) ? fs.readFileSync(entryPath, 'utf8') : null;
  if (previous !== content) {
    fs.writeFileSync(entryPath, content, 'utf8');
  }

  return entryPath;
};

const resolveOutputPath = (inputPath: string, format: OutputFormat, output?: string): string => {
  if (output) {
    const resolvedOutput = path.resolve(process.cwd(), output);
    const stat = fs.existsSync(resolvedOutput) ? fs.statSync(resolvedOutput) : null;

    if (stat?.isDirectory()) {
      return path.join(resolvedOutput, `${path.parse(inputPath).name}.${format}`);
    }

    return resolvedOutput;
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  return path.join(DEFAULT_OUTPUT_DIR, `${path.parse(inputPath).name}-${timestamp}.${format}`);
};

const renderVideo = async (): Promise<void> => {
  const options = parseCliOptions();
  const inputPath = resolveInputPath(options.input);
  const bundleInputPath = prepareInputForBundle(inputPath);
  const codec = formatToCodec(options.format);
  const outputPath = resolveOutputPath(inputPath, options.format, options.output);

  ensureFfmpegAvailable();
  fs.mkdirSync(path.dirname(outputPath), {recursive: true});

  const entryPoint = createGeneratedEntry(bundleInputPath, options);

  console.log('Сборка Remotion bundle...');
  const serveUrl = await bundle({
    entryPoint,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        modules: [
          path.resolve(process.cwd(), 'node_modules'),
          ...(
            Array.isArray(config.resolve?.modules)
              ? config.resolve.modules
              : []
          ),
        ],
      },
    }),
    onProgress: (progress) => {
      const percent = toPercent(progress);
      process.stdout.write(`\rСборка: ${percent}%`);
    },
  });
  process.stdout.write('\n');

  console.log('Поиск композиций...');
  const compositions = await getCompositions(serveUrl, {
    inputProps: options.props ?? {},
  });

  const validCompositions = compositions.filter(Boolean) as Exclude<(typeof compositions)[number], null>[];

  if (validCompositions.length === 0) {
    fail('В TSX-файле не найдены Remotion-композиции.');
  }

  const selectedComposition =
    (options.composition
      ? validCompositions.find((candidate) => candidate.id === options.composition)
      : validCompositions[0]) ?? null;

  if (!selectedComposition) {
    const available = validCompositions.map((candidate) => candidate.id).join(', ');
    return fail(`Композиция "${options.composition}" не найдена. Доступны: ${available}.`);
  }
  const composition = selectedComposition as NonNullable<typeof selectedComposition>;

  console.log(`Рендер: ${composition.id} -> ${outputPath}`);
  console.log(`Формат: ${options.format.toUpperCase()}, кодек: ${codec}`);

  await renderMedia({
    composition,
    serveUrl,
    codec,
    outputLocation: outputPath,
    inputProps: options.props ?? {},
    concurrency: options.concurrency,
    overwrite: true,
    onProgress: ({progress}) => {
      const percent = toPercent(progress);
      process.stdout.write(`\rРендер: ${percent}%`);
    },
  });

  process.stdout.write('\n');
  console.log(`Готово: ${outputPath}`);
};

renderVideo().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Ошибка рендера: ${message}`);
  process.exit(1);
});
