import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import type {CompositionConfig} from '../config';

export type VideoProps = {
  title: string;
  subtitle: string;
  accent: string;
};

export const compositionConfig: CompositionConfig<VideoProps> = {
  id: 'RussianDarkPurpleVideo',
  fps: 30,
  durationInFrames: 150,
  width: 1920,
  height: 1080,
  defaultProps: {
    title: 'Видео готово к рендеру',
    subtitle: 'Remotion + FFmpeg: MP4, WebM и MOV из TSX',
    accent: '#B86BFF',
  },
};

const glow = {
  position: 'absolute',
  borderRadius: '999px',
  filter: 'blur(90px)',
  opacity: 0.7,
} satisfies React.CSSProperties;

export const Video: React.FC<VideoProps> = ({title, subtitle, accent}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: {
      damping: 18,
      stiffness: 110,
      mass: 0.8,
    },
  });

  const pulse = interpolate(frame, [0, 75, 150], [0.85, 1, 0.85], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        background:
          'radial-gradient(circle at 20% 15%, #38206F 0%, transparent 34%), linear-gradient(135deg, #12071F 0%, #21103D 48%, #090410 100%)',
        color: '#FFFFFF',
        fontFamily: 'Inter, Segoe UI, Arial, sans-serif',
        overflow: 'hidden',
      }}
    >
      <div style={{...glow, left: 120, top: 80, width: 520, height: 520, background: '#7434FF'}} />
      <div style={{...glow, right: 90, bottom: 80, width: 620, height: 620, background: '#C253FF'}} />
      <div
        style={{
          position: 'absolute',
          inset: 80,
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: 48,
          background: 'rgba(20, 9, 38, 0.62)',
          boxShadow: '0 24px 90px rgba(0, 0, 0, 0.45)',
        }}
      />
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          height: '100%',
          padding: '0 180px',
          transform: `translateY(${interpolate(enter, [0, 1], [70, 0])}px)`,
          opacity: enter,
        }}
      >
        <div
          style={{
            alignSelf: 'flex-start',
            borderRadius: 999,
            padding: '18px 30px',
            marginBottom: 42,
            background: 'rgba(184, 107, 255, 0.14)',
            border: `1px solid ${accent}`,
            color: '#E8D7FF',
            fontSize: 34,
            letterSpacing: 1.4,
            textTransform: 'uppercase',
          }}
        >
          НЕЙРОНОВО.РФ Render Engine
        </div>
        <h1
          style={{
            margin: 0,
            maxWidth: 1280,
            fontSize: 106,
            lineHeight: 1.02,
            fontWeight: 800,
            letterSpacing: -3.8,
            textShadow: '0 18px 60px rgba(0, 0, 0, 0.42)',
          }}
        >
          {title}
        </h1>
        <p
          style={{
            margin: '38px 0 0',
            maxWidth: 1020,
            fontSize: 42,
            lineHeight: 1.26,
            color: '#D9C8FF',
          }}
        >
          {subtitle}
        </p>
        <div
          style={{
            marginTop: 74,
            width: 360,
            height: 10,
            borderRadius: 999,
            background: accent,
            transform: `scaleX(${pulse})`,
            transformOrigin: 'left center',
            boxShadow: `0 0 42px ${accent}`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};

export default Video;
