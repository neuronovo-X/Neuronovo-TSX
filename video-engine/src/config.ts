import path from 'node:path';

export const SUPPORTED_FORMATS = ['mp4', 'webm', 'mov'] as const;
export const SUPPORTED_FPS_VALUES = [24, 30, 50, 60] as const;

export type OutputFormat = (typeof SUPPORTED_FORMATS)[number];
export type SupportedFps = (typeof SUPPORTED_FPS_VALUES)[number];
export type RenderCodec = 'h264' | 'vp9' | 'prores';

export type CompositionConfig<Props extends Record<string, unknown> = Record<string, unknown>> = {
  id?: string;
  fps?: number;
  durationInSeconds?: number;
  durationInFrames?: number;
  width?: number;
  height?: number;
  defaultProps?: Props;
};

export type RenderOverrides = {
  fps?: number;
  duration?: number;
  width?: number;
  height?: number;
};

export type RenderCliOptions = RenderOverrides & {
  input: string;
  format: OutputFormat;
  output?: string;
  composition?: string;
  props?: Record<string, unknown>;
  propsFile?: string;
  concurrency?: number;
};

export const DEFAULT_RENDER_CONFIG: Required<Pick<CompositionConfig, 'fps' | 'durationInFrames' | 'width' | 'height'>> = {
  fps: 30,
  durationInFrames: 150,
  width: 1920,
  height: 1080,
};

export const DEFAULT_OUTPUT_DIR = path.resolve(process.cwd(), 'renders');

export const formatToCodec = (format: OutputFormat): RenderCodec => {
  const codecs: Record<OutputFormat, RenderCodec> = {
    mp4: 'h264',
    webm: 'vp9',
    mov: 'prores',
  };

  return codecs[format];
};

export const isOutputFormat = (value: string): value is OutputFormat => {
  return SUPPORTED_FORMATS.includes(value as OutputFormat);
};

export const isSupportedFps = (value: number): value is SupportedFps => {
  return SUPPORTED_FPS_VALUES.includes(value as SupportedFps);
};
