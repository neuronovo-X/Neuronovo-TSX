import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {DEFAULT_RENDER_CONFIG} from './config';
import Video, {compositionConfig} from './compositions/Video';

const RemotionRoot: React.FC = () => {
  return React.createElement(Composition, {
    id: compositionConfig.id ?? 'Video',
    component: Video as unknown as React.ComponentType<Record<string, unknown>>,
    durationInFrames: compositionConfig.durationInFrames ?? DEFAULT_RENDER_CONFIG.durationInFrames,
    fps: compositionConfig.fps ?? DEFAULT_RENDER_CONFIG.fps,
    width: compositionConfig.width ?? DEFAULT_RENDER_CONFIG.width,
    height: compositionConfig.height ?? DEFAULT_RENDER_CONFIG.height,
    defaultProps: compositionConfig.defaultProps ?? {},
  });
};

registerRoot(RemotionRoot);
