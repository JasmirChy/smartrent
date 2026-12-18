import React, { useEffect, useRef, useState } from 'react';
import { RotateCw, Compass, ZoomIn, ZoomOut, AlertTriangle } from 'lucide-react';
import { getSafeMediaUrl } from '../../utils/mediaUrl';

const VERTEX_SHADER = `
  attribute vec3 aPosition;
  attribute vec2 aTexCoord;
  uniform mat4 uMatrix;
  varying vec2 vTexCoord;
  void main() {
    vTexCoord = aTexCoord;
    gl_Position = uMatrix * vec4(aPosition, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;
  uniform sampler2D uTexture;
  varying vec2 vTexCoord;
  void main() {
    gl_FragColor = texture2D(uTexture, vTexCoord);
  }
`;

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vsSource, fsSource) {
  const vs = createShader(gl, gl.VERTEX_SHADER, vsSource);
  const fs = createShader(gl, gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function buildSphereGeometry(latBands = 32, lonBands = 48, radius = 1) {
  const positions = [];
  const texCoords = [];
  const indices = [];

  for (let lat = 0; lat <= latBands; lat++) {
    const theta = (lat * Math.PI) / latBands;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);

    for (let lon = 0; lon <= lonBands; lon++) {
      const phi = (lon * 2 * Math.PI) / lonBands;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);

      const x = cosPhi * sinTheta;
      const y = cosTheta;
      const z = sinPhi * sinTheta;

      positions.push(radius * x, radius * y, radius * z);
      texCoords.push(1 - lon / lonBands, lat / latBands);
    }
  }

  for (let lat = 0; lat < latBands; lat++) {
    for (let lon = 0; lon < lonBands; lon++) {
      const first = lat * (lonBands + 1) + lon;
      const second = first + lonBands + 1;
      indices.push(first, second, first + 1);
      indices.push(second, second + 1, first + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    texCoords: new Float32Array(texCoords),
    indices: new Uint16Array(indices),
  };
}

function perspectiveMatrix(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return [
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ];
}

function multiplyMat4(a, b) {
  const out = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      out[i * 4 + j] =
        a[0 * 4 + j] * b[i * 4 + 0] +
        a[1 * 4 + j] * b[i * 4 + 1] +
        a[2 * 4 + j] * b[i * 4 + 2] +
        a[3 * 4 + j] * b[i * 4 + 3];
    }
  }
  return out;
}

function rotateXMat4(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    1, 0, 0, 0,
    0, c, s, 0,
    0, -s, c, 0,
    0, 0, 0, 1,
  ];
}

function rotateYMat4(angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    0, 0, 0, 1,
  ];
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export default function PanoramaViewer({
  src,
  caption = '',
  className = '',
  autoRotateDefault = false,
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    yaw: 0,
    pitch: 0,
    fov: 75,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoRotate: autoRotateDefault,
  });

  const [autoRotate, setAutoRotate] = useState(autoRotateDefault);
  const [fovDisplay, setFovDisplay] = useState(75);
  const [fallbackFlat, setFallbackFlat] = useState(false);
  const [errorNote, setErrorNote] = useState('');

  const resolvedSrc = getSafeMediaUrl ? getSafeMediaUrl(src) : src;

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    setFallbackFlat(false);
    setErrorNote('');
    stateRef.current.yaw = 0;
    stateRef.current.pitch = 0;
    stateRef.current.fov = 75;
    setFovDisplay(75);

    const canvas = canvasRef.current;
    if (!canvas || !resolvedSrc) return;

    const gl =
      canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: false }) ||
      canvas.getContext('experimental-webgl');

    if (!gl) {
      setFallbackFlat(true);
      setErrorNote('WebGL unavailable — showing flat photo.');
      return;
    }

    const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    if (!program) {
      setFallbackFlat(true);
      setErrorNote('Shader init failed — showing flat photo.');
      return;
    }

    const sphere = buildSphereGeometry(32, 48, 1);

    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, sphere.positions, gl.STATIC_DRAW);

    const texBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, texBuf);
    gl.bufferData(gl.ARRAY_BUFFER, sphere.texCoords, gl.STATIC_DRAW);

    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sphere.indices, gl.STATIC_DRAW);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([30, 41, 59, 255])
    );

    const aPosition = gl.getAttribLocation(program, 'aPosition');
    const aTexCoord = gl.getAttribLocation(program, 'aTexCoord');
    const uMatrix = gl.getUniformLocation(program, 'uMatrix');
    const uTexture = gl.getUniformLocation(program, 'uTexture');

    let disposed = false;
    let rafId = 0;
    let textureReady = false;

    const resizeCanvas = () => {
      if (disposed) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const resizeObserver = new ResizeObserver(resizeCanvas);
    resizeObserver.observe(canvas);
    resizeCanvas();

    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (disposed) return;
      try {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        textureReady = true;
      } catch {
        setFallbackFlat(true);
        setErrorNote('Texture blocked (CORS/WebGL) — showing flat photo.');
      }
    };
    image.onerror = () => {
      if (disposed) return;
      setFallbackFlat(true);
      setErrorNote('Could not load 360° texture — showing flat photo.');
    };
    image.src = resolvedSrc;

    const render = () => {
      if (disposed) return;
      resizeCanvas();

      const st = stateRef.current;
      if (st.autoRotate && !st.dragging) {
        st.yaw += 0.0025;
      }

      const aspect = canvas.width / Math.max(1, canvas.height);
      const proj = perspectiveMatrix((st.fov * Math.PI) / 180, aspect, 0.1, 100);
      const rotPitch = rotateXMat4(st.pitch);
      const rotYaw = rotateYMat4(st.yaw);
      const mvp = multiplyMat4(proj, multiplyMat4(rotPitch, rotYaw));

      gl.clearColor(0.06, 0.09, 0.16, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);

      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.enableVertexAttribArray(aPosition);
      gl.vertexAttribPointer(aPosition, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, texBuf);
      gl.enableVertexAttribArray(aTexCoord);
      gl.vertexAttribPointer(aTexCoord, 2, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(uTexture, 0);
      gl.uniformMatrix4fv(uMatrix, false, new Float32Array(mvp));

      if (textureReady || sphere.indices.length > 0) {
        gl.drawElements(gl.TRIANGLES, sphere.indices.length, gl.UNSIGNED_SHORT, 0);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    const handleContextLost = (e) => {
      e.preventDefault();
      if (!disposed) {
        setFallbackFlat(true);
        setErrorNote('WebGL context lost — showing flat photo.');
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      image.onload = null;
      image.onerror = null;
      image.src = '';
      gl.deleteTexture(texture);
      gl.deleteBuffer(posBuf);
      gl.deleteBuffer(texBuf);
      gl.deleteBuffer(idxBuf);
      gl.deleteProgram(program);
    };
  }, [resolvedSrc]);

  const handlePointerDown = (e) => {
    stateRef.current.dragging = true;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!stateRef.current.dragging) return;
    const dx = e.clientX - stateRef.current.lastX;
    const dy = e.clientY - stateRef.current.lastY;
    stateRef.current.lastX = e.clientX;
    stateRef.current.lastY = e.clientY;

    const sensitivity = 0.0055 * (stateRef.current.fov / 75);
    stateRef.current.yaw += dx * sensitivity;
    stateRef.current.pitch = clamp(
      stateRef.current.pitch + dy * sensitivity,
      -Math.PI / 2 + 0.08,
      Math.PI / 2 - 0.08
    );
  };

  const handlePointerUp = (e) => {
    stateRef.current.dragging = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const adjustFov = (delta) => {
    const next = clamp(stateRef.current.fov + delta, 35, 105);
    stateRef.current.fov = next;
    setFovDisplay(next);
  };

  const handleWheel = (e) => {
    e.preventDefault();
    adjustFov(e.deltaY > 0 ? 5 : -5);
  };

  const resetView = () => {
    stateRef.current.yaw = 0;
    stateRef.current.pitch = 0;
    stateRef.current.fov = 75;
    setFovDisplay(75);
  };

  if (fallbackFlat) {
    return (
      <div className={`relative overflow-hidden bg-slate-900 ${className}`}>
        <img
          src={resolvedSrc}
          alt={caption || '360° room panorama fallback'}
          className="h-full w-full object-cover"
        />
        <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          {errorNote || 'Showing flat view'}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-slate-950 select-none ${className}`}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="h-full w-full cursor-grab active:cursor-grabbing touch-none block"
      />

      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600/90 px-2.5 py-1 text-[11px] font-bold text-white shadow">
          <Compass className="h-3.5 w-3.5" />
          360° Drag & Scroll
        </span>
        {caption && (
          <span className="hidden sm:inline-block rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-medium text-slate-200">
            {caption}
          </span>
        )}
      </div>

      <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => adjustFov(-10)}
          className="rounded-lg bg-slate-950/80 p-2 text-slate-200 hover:bg-slate-800"
          title="Zoom in"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => adjustFov(10)}
          className="rounded-lg bg-slate-950/80 p-2 text-slate-200 hover:bg-slate-800"
          title="Zoom out"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setAutoRotate((prev) => !prev)}
          className={`rounded-lg px-2.5 py-2 text-[11px] font-semibold ${
            autoRotate
              ? 'bg-indigo-600 text-white'
              : 'bg-slate-950/80 text-slate-200 hover:bg-slate-800'
          }`}
          title="Toggle auto-rotate"
        >
          Auto
        </button>
        <button
          type="button"
          onClick={resetView}
          className="rounded-lg bg-slate-950/80 p-2 text-slate-200 hover:bg-slate-800"
          title="Reset angle"
        >
          <RotateCw className="h-4 w-4" />
        </button>
        <span className="rounded-lg bg-slate-950/75 px-2 py-1.5 text-[11px] font-mono text-slate-300">
          {fovDisplay}°
        </span>
      </div>
    </div>
  );
}
