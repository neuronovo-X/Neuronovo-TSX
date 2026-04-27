# Нейроново TSX Video Render Engine

**Нейроново TSX** — простой движок для рендера видео из TSX-композиций Remotion в видеофайлы через FFmpeg.


Проект рассчитан на Windows и удобный сценарий работы: перетащили `.tsx`, `.ts` или `.txt` файл на `render-tsx.bat`, выбрали режим, получили `.mp4`, `.webm` или `.mov`.

## Возможности

- Рендер TSX-компонентов Remotion в видео.
- Поддержка файлов `.tsx`, `.ts` и `.txt` с TSX-кодом внутри.
- Поддержка `compositionConfig` прямо внутри TSX-файла.
- Автоматическое чтение `id`, `durationInSeconds`, `fps`, `width`, `height`.
- Форматы: MP4/H.264, WebM/VP9, MOV/ProRes.
- Удобный Windows-запуск через `.bat`.
- Русский интерфейс в тёмно-фиолетовом стиле.
- CLI для автоматизации и ручных запусков.

## Требования

Перед запуском установите:

- **Node.js LTS**: https://nodejs.org/
- **FFmpeg**: https://ffmpeg.org/
- Windows PowerShell, он уже есть в Windows 10/11.

Важно: после установки FFmpeg путь к `ffmpeg.exe` должен быть добавлен в `PATH`. Проверка:

```powershell
ffmpeg -version
node -v
npm -v
```

Если команды не находятся, перезапустите терминал или Windows.



## Быстрый старт

Просто перетащите `.tsx`, `.ts` или `.txt` файл прямо на `render-tsx.bat`.

Скрипт автоматически проверяет окружение, устанавливает зависимости и собирает движок при необходимости.

---

## Ручная установка

Откройте папку проекта:

```powershell
cd Neuronovo-TSX
```

Установите зависимости и соберите движок:

```powershell
npm run install:engine
npm run build
```

Запустите простой рендер:

```powershell
.\render-tsx.bat
```

Можно также перетащить `.tsx`, `.ts` или `.txt` файл прямо на `render-tsx.bat`.

## Как должен выглядеть TSX-файл

Файл должен экспортировать React-компонент и `compositionConfig`. Расширение может быть `.tsx`, `.ts` или `.txt`, если внутри находится полноценный TSX-код.

Пример:

```tsx
import React from 'react';
import {AbsoluteFill} from 'remotion';

export const compositionConfig = {
  id: 'OceanExpeditionAtlantisIntro',
  durationInSeconds: 5,
  fps: 30,
  width: 1920,
  height: 1080,
};

const OceanExpeditionAtlantisIntro: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        background: '#12071F',
        color: '#FFFFFF',
        fontSize: 80,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      НЕЙРОНОВО.РФ
    </AbsoluteFill>
  );
};

export default OceanExpeditionAtlantisIntro;
```

Поддерживаемые поля `compositionConfig`:

- `id` — идентификатор композиции.
- `durationInSeconds` — длительность в секундах.
- `durationInFrames` — длительность в кадрах, если удобнее указывать кадры.
- `fps` — частота кадров. Поддерживается `24`, `30`, `50`, `60`.
- `width` — ширина видео.
- `height` — высота видео.
- `defaultProps` — props по умолчанию для компонента.

Если указан `durationInSeconds`, движок сам рассчитает количество кадров.

## Работа через render-tsx.bat

`render-tsx.bat` находится в корне проекта.

Сценарий:

1. Запустите `render-tsx.bat`.
2. Укажите путь к `.tsx`, `.ts` или `.txt` файлу или перетащите файл на `.bat`.
3. Выберите режим настроек.
4. По умолчанию выбран режим `Использовать данные из файла compositionConfig`.
5. Нажмите Enter, и рендер начнётся сразу.

Результат сохраняется в корень проекта:

```text
имя_файла_2026-04-27_12-00-00.mp4
```

Если выбран ручной режим, можно переопределить формат, FPS, длительность и размер.

## Запуск Remotion Studio

Для визуальной разработки композиции:

```powershell
cd video-engine
npm run dev
```

Или через меню:

```powershell
cd video-engine
.\start.bat
```

## CLI-запуск

После сборки можно запускать рендер напрямую:

```powershell
cd video-engine
node dist/render.js --input=..\examples\OceanExpeditionAtlantisIntro.tsx --format=mp4
```

Примеры:

```powershell
node dist/render.js --input=..\examples\OceanExpeditionAtlantisIntro.tsx --format=mp4
node dist/render.js --input=..\examples\OceanExpeditionAtlantisIntro.tsx --format=webm --fps=30 --duration=5 --width=1920 --height=1080
node dist/render.js --input=..\examples\OceanExpeditionAtlantisIntro.tsx --format=mov
```

## Структура проекта

```text
Neuronovo-TSX/
  README.md
  render-tsx.bat
  render-tsx.ps1
  examples/
    OceanExpeditionAtlantisIntro.tsx
  video-engine/
    src/
      compositions/
        Video.tsx
      config.ts
      index.ts
      render.ts
    package.json
    remotion.config.ts
    tsconfig.json
```


## Решение частых проблем

Если скрипт пишет, что FFmpeg не найден, установите FFmpeg и добавьте папку `bin` в системный `PATH`.

Если Windows показывает нечитаемый русский текст, запускайте проект через `render-tsx.bat`, а не прямым открытием `.ps1`. `.bat` принудительно читает PowerShell-скрипт как UTF-8.

Если файл не рендерится, проверьте, что в нём есть `export default` React-компонента и `export const compositionConfig`. Для `.txt` содержимое всё равно должно быть валидным TSX-кодом.

## Лицензия

MIT. Используйте проект свободно, сохраняя упоминание **НЕЙРОНОВО.РФ** в публичных форках и демонстрациях.
