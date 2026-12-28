/**
 * Final Coordinates-G0650
 * Phase 2: Accident Coordinate Research Facility Design & Visual Theme
 * Dark navy & deep green facility palettes, glowing cyan markers, golden clues,
 * visible dual-tier coordinate grids, atmospheric particles & smooth animations.
 * Pure Vanilla JavaScript + HTML5 Canvas (no external engines or libraries).
 */

(() => {
  "use strict";

  /* ------------------------------------------------------------------------
   * 1. Constants & Game State Enumeration
   * ------------------------------------------------------------------------ */
  const WORLD_WIDTH = 1280;
  const WORLD_HEIGHT = 720;
  const ARENA_MARGIN = 46;
  const MAX_DELTA = 0.05;
  const STORAGE_KEY_BEST = "final_coordinates_g0650_best_score";
  const STORAGE_KEY_UNLOCK = "final_coordinates_g0650_unlocked_level";

  const GAME_STATES = Object.freeze({
    MENU: "MENU",
    PLAYING: "PLAYING",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY",
  });

  const VALID_TRANSITIONS = Object.freeze({
    [GAME_STATES.MENU]: [GAME_STATES.PLAYING],
    [GAME_STATES.PLAYING]: [
      GAME_STATES.MENU,
      GAME_STATES.LEVEL_COMPLETE,
      GAME_STATES.GAME_OVER,
      GAME_STATES.VICTORY,
    ],
    [GAME_STATES.LEVEL_COMPLETE]: [GAME_STATES.PLAYING, GAME_STATES.MENU],
    [GAME_STATES.GAME_OVER]: [GAME_STATES.PLAYING, GAME_STATES.MENU],
    [GAME_STATES.VICTORY]: [GAME_STATES.PLAYING, GAME_STATES.MENU],
  });

  /* ------------------------------------------------------------------------
   * 1b. Coordinate System Module (Exact 8x8 Grid: Columns A-H, Rows 1-8)
   * ------------------------------------------------------------------------ */
  const GRID_COLS = 8;
  const GRID_ROWS = 8;
  const COLUMN_LETTERS = Object.freeze(["A", "B", "C", "D", "E", "F", "G", "H"]);

  const CoordinateSystem = Object.freeze({
    COLS: GRID_COLS,
    ROWS: GRID_ROWS,
    COLUMNS: COLUMN_LETTERS,

    isValidCell(col, row) {
      return (
        Number.isInteger(col) &&
        Number.isInteger(row) &&
        col >= 0 &&
        col < GRID_COLS &&
        row >= 0 &&
        row < GRID_ROWS
      );
    },

    isValidLabel(label) {
      if (typeof label !== "string") return false;
      return /^[A-Ha-h][1-8]$/.test(label.trim());
    },

    clampCell(col, row) {
      return {
        col: clamp(Math.floor(col), 0, GRID_COLS - 1),
        row: clamp(Math.floor(row), 0, GRID_ROWS - 1),
      };
    },

    parse(label) {
      if (!CoordinateSystem.isValidLabel(label)) return null;
      const clean = label.trim().toUpperCase();
      const col = clean.charCodeAt(0) - 65;
      const row = Number.parseInt(clean[1], 10) - 1;
      return { col, row, columnLetter: clean[0], rowNumber: row + 1, label: clean };
    },

    toLabel(col, row) {
      if (!CoordinateSystem.isValidCell(col, row)) return null;
      return `${COLUMN_LETTERS[col]}${row + 1}`;
    },

    toIndex(coord) {
      if (typeof coord === "string") {
        const parsed = CoordinateSystem.parse(coord);
        return parsed ? { col: parsed.col, row: parsed.row } : null;
      }
      if (coord && CoordinateSystem.isValidCell(coord.col, coord.row)) {
        return { col: coord.col, row: coord.row };
      }
      return null;
    },

    gridToWorld(col, row, metrics) {
      const safe = CoordinateSystem.clampCell(col, row);
      return {
        x: metrics.left + (safe.col + 0.5) * metrics.cellW,
        y: metrics.top + (safe.row + 0.5) * metrics.cellH,
      };
    },

    worldToGrid(x, y, metrics) {
      const rawCol = Math.floor((x - metrics.left) / metrics.cellW);
      const rawRow = Math.floor((y - metrics.top) / metrics.cellH);
      const inBounds = CoordinateSystem.isValidCell(rawCol, rawRow);
      const safe = CoordinateSystem.clampCell(rawCol, rawRow);
      return {
        col: safe.col,
        row: safe.row,
        columnLetter: COLUMN_LETTERS[safe.col],
        rowNumber: safe.row + 1,
        label: CoordinateSystem.toLabel(safe.col, safe.row),
        inBounds,
      };
    },

    identify(x, y, metrics) {
      return CoordinateSystem.worldToGrid(x, y, metrics);
    },

    getNeighbors(col, row) {
      const dirs = [
        { name: "N", dc: 0, dr: -1 },
        { name: "S", dc: 0, dr: 1 },
        { name: "E", dc: 1, dr: 0 },
        { name: "W", dc: -1, dr: 0 },
      ];
      return dirs
        .map((d) => ({ name: d.name, col: col + d.dc, row: row + d.dr }))
        .filter((n) => CoordinateSystem.isValidCell(n.col, n.row))
        .map((n) => ({ ...n, label: CoordinateSystem.toLabel(n.col, n.row) }));
    },

    diff(from, to) {
      const a = CoordinateSystem.toIndex(from);
      const b = CoordinateSystem.toIndex(to);
      if (!a || !b) return null;
      const dCol = b.col - a.col;
      const dRow = b.row - a.row;
      const manhattan = Math.abs(dCol) + Math.abs(dRow);
      const chebyshev = Math.max(Math.abs(dCol), Math.abs(dRow));
      const euclidean = Math.hypot(dCol, dRow);
      const ns = dRow < 0 ? "N" : dRow > 0 ? "S" : "";
      const ew = dCol > 0 ? "E" : dCol < 0 ? "W" : "";
      return {
        dCol,
        dRow,
        manhattan,
        chebyshev,
        euclidean,
        direction: `${ns}${ew}` || "HERE",
      };
    },

    distance(from, to) {
      const result = CoordinateSystem.diff(from, to);
      return result ? result.manhattan : null;
    },
  });

  /* ------------------------------------------------------------------------
   * 1c. Final Coordinate Deduction System (Consistency & Uniqueness Engine)
   * ------------------------------------------------------------------------ */
  const CoordinateDeduction = Object.freeze({
    allCells() {
      const cells = [];
      for (let r = 0; r < GRID_ROWS; r += 1) {
        for (let c = 0; c < GRID_COLS; c += 1) {
          cells.push({ col: c, row: r, label: CoordinateSystem.toLabel(c, r) });
        }
      }
      return cells;
    },

    buildConstraintClue(clue, clueIndex, destCell) {
      const delta = CoordinateSystem.diff({ col: clue.col, row: clue.row }, destCell);
      if (!delta) {
        return {
          hintText: clue.log,
          test: () => true,
        };
      }

      const mode = clueIndex % 5;
      if (mode === 0) {
        const targetDist = delta.manhattan;
        return {
          type: "manhattan",
          hintText: `Destination is ${targetDist} steps (Manhattan) from ${clue.cellLabel}.`,
          test: (c, r) => CoordinateSystem.distance({ col: clue.col, row: clue.row }, { col: c, row: r }) === targetDist,
        };
      }

      if (mode === 1) {
        const colLetter = COLUMN_LETTERS[destCell.col];
        return {
          type: "column_exact",
          hintText: `Signal aligned near column ${colLetter} (dest column confirmed).`,
          test: (c) => c === destCell.col,
        };
      }

      if (mode === 2) {
        const rowNum = destCell.row + 1;
        return {
          type: "row_exact",
          hintText: `Signal resonates along row ${rowNum} (dest row confirmed).`,
          test: (_c, r) => r === destCell.row,
        };
      }

      if (mode === 3) {
        const targetCheb = delta.chebyshev;
        return {
          type: "chebyshev",
          hintText: `Radial offset from ${clue.cellLabel} is ${targetCheb} (Chebyshev).`,
          test: (c, r) => Math.max(Math.abs(c - clue.col), Math.abs(r - clue.row)) === targetCheb,
        };
      }

      const dir = delta.direction;
      return {
        type: "direction",
        hintText: `From ${clue.cellLabel}, trace bearing ${dir} toward the airlock.`,
        test: (c, r) => {
          const d = CoordinateSystem.diff({ col: clue.col, row: clue.row }, { col: c, row: r });
          return d !== null && d.direction === dir;
        },
      };
    },

    evaluate(clues) {
      const list = Array.isArray(clues) ? clues : [];
      const candidates = CoordinateDeduction.allCells().filter((cell) =>
        list.every((clue) => typeof clue.test !== "function" || clue.test(cell.col, cell.row))
      );
      const count = candidates.length;
      const isConsistent = count > 0;
      const isUnique = count === 1;
      return {
        candidates,
        candidateCount: count,
        isConsistent,
        isUnique,
        deduced: isUnique ? candidates[0] : null,
      };
    },

    validateConsistency(clues) {
      const result = CoordinateDeduction.evaluate(clues);
      return {
        consistent: result.isConsistent,
        unique: result.isUnique,
        remainingCount: result.candidateCount,
      };
    },
  });

  /* ------------------------------------------------------------------------
   * 2. Facility Wing Definitions (Accident Coordinate Research Facility)
   * ------------------------------------------------------------------------ */
  const LEVELS = Object.freeze([
    {
      id: 1,
      code: "G0650-A",
      name: "Tutorial Atrium",
      parTime: 180,
      timeLimit: 180,
      playerStartCoord: "A1",
      playerStart: { x: 120, y: 98 },
      destCoord: "D6",
      gate: { x: 565, y: 482, radius: 42 },
      beacons: [
        { coord: "B2", x: 268, y: 175, code: "G-01", log: "Tutorial log 1: Check distance from B2." },
        { coord: "D3", x: 565, y: 252, code: "G-02", log: "Tutorial log 2: Trace the destination column." },
        { coord: "F6", x: 862, y: 482, code: "G-03", log: "Tutorial log 3: Confirm row and select the cell." },
      ],
      obstacles: [],
      patrols: [],
      mines: [],
      beams: [],
      spills: [
        { x: 340, y: 440, rx: 64, ry: 30, angle: 0.2 },
        { x: 920, y: 220, rx: 56, ry: 28, angle: -0.25 },
      ],
    },
    {
      id: 2,
      code: "G0650-B",
      name: "Containment Wing",
      parTime: 150,
      timeLimit: 150,
      playerStartCoord: "A7",
      playerStart: { x: 130, y: 590 },
      destCoord: "G3",
      gate: { x: 1010, y: 252, radius: 42 },
      beacons: [
        { coord: "B2", x: 268, y: 175, code: "C-01", log: "Coolant valve ruptured near Terminal 4." },
        { coord: "D6", x: 565, y: 482, code: "C-02", log: "Autonomous drones lost safe-zone lock." },
        { coord: "E2", x: 713, y: 175, code: "C-03", log: "Golden shards still hold the true coordinates." },
        { coord: "F7", x: 862, y: 558, code: "C-04", log: "Core Vault seal responds to four keys." },
      ],
      obstacles: [
        { x: 410, y: 360, radius: 38, label: "CORE-B1" },
        { x: 865, y: 360, radius: 36, label: "CORE-B2" },
      ],
      patrols: [
        { x1: 200, y1: 315, x2: 620, y2: 315, speed: 185, radius: 16, phase: 0.2 },
        { x1: 630, y1: 425, x2: 1060, y2: 425, speed: 195, radius: 16, phase: 1.9 },
        { x1: 640, y1: 115, x2: 640, y2: 615, speed: 155, radius: 18, phase: 0.8 },
      ],
      mines: [
        { x: 470, y: 165, radius: 16, pulseOffset: 0.5 },
        { x: 960, y: 225, radius: 16, pulseOffset: 2.1 },
      ],
      beams: [
        { cx: 640, cy: 360, length: 170, angle: 0, angularSpeed: 0.72 },
      ],
      hazardCells: ["C3", "E5", "F2"],
      spills: [
        { x: 300, y: 495, rx: 76, ry: 38, angle: -0.2 },
        { x: 880, y: 205, rx: 64, ry: 32, angle: 0.35 },
      ],
    },
    {
      id: 3,
      code: "G0650-C",
      name: "Core Vault",
      parTime: 120,
      timeLimit: 120,
      playerStart: { x: 125, y: 360 },
      gate: { x: 1145, y: 360, radius: 44 },
      beacons: [
        { x: 315, y: 145, code: "V-01", log: "Final equation split before emergency lock." },
        { x: 315, y: 575, code: "V-02", log: "Latitude fragment verified inside Vault." },
        { x: 640, y: 155, code: "V-03", log: "Longitude drift stabilized at zero." },
        { x: 640, y: 565, code: "V-04", log: "Emergency relay primed for uplink." },
        { x: 965, y: 360, code: "V-05", log: "Final Coordinates G0650 unlocked. Exit now." },
      ],
      obstacles: [
        { x: 480, y: 360, radius: 32, label: "EMIT-1" },
        { x: 800, y: 360, radius: 32, label: "EMIT-2" },
      ],
      patrols: [
        { x1: 235, y1: 110, x2: 235, y2: 610, speed: 185, radius: 16, phase: 0.1 },
        { x1: 420, y1: 180, x2: 860, y2: 180, speed: 215, radius: 16, phase: 1.1 },
        { x1: 860, y1: 540, x2: 420, y2: 540, speed: 215, radius: 16, phase: 2.4 },
        { x1: 1035, y1: 125, x2: 1035, y2: 595, speed: 205, radius: 17, phase: 0.6 },
      ],
      mines: [
        { x: 640, y: 360, radius: 20, pulseOffset: 0.0 },
        { x: 375, y: 270, radius: 15, pulseOffset: 1.3 },
        { x: 905, y: 450, radius: 15, pulseOffset: 2.6 },
      ],
      beams: [
        { cx: 480, cy: 360, length: 135, angle: 0.4, angularSpeed: 0.95 },
        { cx: 800, cy: 360, length: 135, angle: 2.1, angularSpeed: -0.95 },
      ],
      hazardCells: ["B4", "D2", "E7", "G5"],
      spills: [
        { x: 640, y: 360, rx: 110, ry: 56, angle: 0.0 },
        { x: 315, y: 360, rx: 48, ry: 28, angle: 0.5 },
      ],
    },
  ]);

  /* ------------------------------------------------------------------------
   * 3. Game State Manager
   * ------------------------------------------------------------------------ */
  class StateManager {
    constructor(initialState = GAME_STATES.MENU) {
      this.current = initialState;
      this.previous = null;
      this.stateTime = 0;
      this.listeners = new Set();
    }

    onChange(callback) {
      this.listeners.add(callback);
      return () => this.listeners.delete(callback);
    }

    is(state) {
      return this.current === state;
    }

    setState(nextState, payload = {}) {
      if (!Object.values(GAME_STATES).includes(nextState)) {
        throw new Error(`Invalid game state: ${nextState}`);
      }
      if (this.current === nextState) {
        return false;
      }
      const allowed = VALID_TRANSITIONS[this.current] || [];
      if (!allowed.includes(nextState)) {
        console.warn(`Blocked state transition: ${this.current} -> ${nextState}`);
        return false;
      }

      this.previous = this.current;
      this.current = nextState;
      this.stateTime = 0;

      for (const listener of this.listeners) {
        listener(this.current, this.previous, payload);
      }
      return true;
    }

    tick(dt) {
      this.stateTime += dt;
    }
  }

  /* ------------------------------------------------------------------------
   * 4. Procedural Audio Effects (Zero External Assets Required)
   * ------------------------------------------------------------------------ */
  class AudioFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.musicTimer = null;
      this.musicStep = 0;
    }

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        if (!this.muted) this.startMusic();
        return;
      }
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
        if (!this.muted) this.startMusic();
      }
    }

    startMusic() {
      if (this.musicTimer || !this.ctx || this.muted) return;
      // Subtle ambient research-facility chord arpeggio (D minor / F / C / A minor)
      const notes = [146.83, 220.0, 261.63, 220.0, 174.61, 220.0, 293.66, 261.63];
      this.musicTimer = window.setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== "running") return;
        const freq = notes[this.musicStep % notes.length];
        this.tone(freq, 0.9, "sine", 0.022, freq * 0.995);
        if (this.musicStep % 4 === 0) {
          this.tone(freq * 0.5, 1.8, "triangle", 0.024, freq * 0.5);
        }
        this.musicStep += 1;
      }, 850);
    }

    stopMusic() {
      if (this.musicTimer) {
        window.clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.muted) {
        this.stopMusic();
      } else {
        this.startMusic();
      }
      return this.muted;
    }

    tone(freq, duration, type = "sine", volume = 0.08, endFreq = null, delay = 0) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playClick() {
      this.tone(520, 0.07, "triangle", 0.05, 680);
    }

    playDash() {
      this.tone(240, 0.16, "sawtooth", 0.05, 620);
      this.tone(180, 0.18, "triangle", 0.04, 90);
    }

    playBeacon(index) {
      const base = 440 + index * 65;
      this.tone(base, 0.14, "sine", 0.08, base * 1.15);
      this.tone(base * 1.5, 0.22, "triangle", 0.06, base * 1.5, 0.07);
    }

    playGateOpen() {
      this.tone(392, 0.22, "triangle", 0.07, 392, 0.0);
      this.tone(523.25, 0.24, "triangle", 0.07, 523.25, 0.08);
      this.tone(659.25, 0.34, "sine", 0.08, 659.25, 0.16);
    }

    playHit() {
      this.tone(175, 0.24, "sawtooth", 0.1, 52);
      this.tone(95, 0.28, "square", 0.06, 38, 0.02);
    }

    playLevelComplete() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        this.tone(freq, 0.24, "triangle", 0.075, freq, i * 0.08);
      });
    }

    playVictory() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        this.tone(freq, 0.38, i % 2 === 0 ? "triangle" : "sine", 0.08, freq, i * 0.095);
      });
    }

    playGameOver() {
      [330, 261.63, 196, 146.83].forEach((freq, i) => {
        this.tone(freq, 0.28, "sawtooth", 0.055, freq * 0.92, i * 0.1);
      });
    }
  }

  /* ------------------------------------------------------------------------
   * 5. Input Controller (Keyboard + Pointer/Touch Drag Steering)
   * ------------------------------------------------------------------------ */
  class InputHandler {
    constructor(canvas, worldMapper) {
      this.canvas = canvas;
      this.worldMapper = worldMapper;
      this.keys = new Set();
      this.stepQueue = [];
      this.dashQueued = false;
      this.pointerActive = false;
      this.pointerWorld = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };

      this._onKeyDown = this.handleKeyDown.bind(this);
      this._onKeyUp = this.handleKeyUp.bind(this);
      this._onBlur = this.clear.bind(this);
      this._onPointerDown = this.handlePointerDown.bind(this);
      this._onPointerMove = this.handlePointerMove.bind(this);
      this._onPointerUp = this.handlePointerUp.bind(this);

      window.addEventListener("keydown", this._onKeyDown, { passive: false });
      window.addEventListener("keyup", this._onKeyUp);
      window.addEventListener("blur", this._onBlur);
      canvas.addEventListener("pointerdown", this._onPointerDown);
      window.addEventListener("pointermove", this._onPointerMove);
      window.addEventListener("pointerup", this._onPointerUp);
      window.addEventListener("pointercancel", this._onPointerUp);
    }

    setActionCallback(callback) {
      this.onGlobalKey = callback;
    }

    handleKeyDown(e) {
      const code = e.code;
      const movementKeys = [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Space",
      ];
      if (movementKeys.includes(code)) {
        e.preventDefault();
      }

      const isRepeat = this.keys.has(code);
      this.keys.add(code);

      if (!isRepeat) {
        if (code === "ArrowUp" || code === "KeyW") this.stepQueue.push({ dc: 0, dr: -1 });
        else if (code === "ArrowDown" || code === "KeyS") this.stepQueue.push({ dc: 0, dr: 1 });
        else if (code === "ArrowLeft" || code === "KeyA") this.stepQueue.push({ dc: -1, dr: 0 });
        else if (code === "ArrowRight" || code === "KeyD") this.stepQueue.push({ dc: 1, dr: 0 });
        if (this.stepQueue.length > 2) this.stepQueue.shift();
      }

      if (!isRepeat && (code === "Space" || code === "ShiftLeft" || code === "ShiftRight")) {
        this.dashQueued = true;
      }

      if (!isRepeat && typeof this.onGlobalKey === "function") {
        this.onGlobalKey(code, e);
      }
    }

    handleKeyUp(e) {
      this.keys.delete(e.code);
    }

    handlePointerDown(e) {
      this.pointerActive = true;
      this.updatePointer(e);
    }

    handlePointerMove(e) {
      if (!this.pointerActive) return;
      this.updatePointer(e);
    }

    handlePointerUp() {
      this.pointerActive = false;
    }

    updatePointer(e) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.pointerWorld = this.worldMapper(sx, sy);
    }

    consumeStep() {
      return this.stepQueue.shift() || null;
    }

    consumeDash() {
      const queued = this.dashQueued;
      this.dashQueued = false;
      return queued;
    }

    getMoveVector(playerX, playerY) {
      let x = 0;
      let y = 0;

      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) y -= 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) y += 1;

      if (x === 0 && y === 0 && this.pointerActive) {
        const dx = this.pointerWorld.x - playerX;
        const dy = this.pointerWorld.y - playerY;
        const dist = Math.hypot(dx, dy);
        if (dist > 14) {
          x = dx / dist;
          y = dy / dist;
        }
      } else {
        const len = Math.hypot(x, y);
        if (len > 1) {
          x /= len;
          y /= len;
        }
      }

      return { x, y };
    }

    clear() {
      this.keys.clear();
      this.stepQueue = [];
      this.dashQueued = false;
      this.pointerActive = false;
    }
  }

  /* ------------------------------------------------------------------------
   * 6. Utility Helpers
   * ------------------------------------------------------------------------ */
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function lerpAngle(current, target, amount) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * clamp(amount, 0, 1);
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatScore(value) {
    return String(Math.max(0, Math.floor(value))).padStart(4, "0");
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function readBestScore() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_BEST);
      const parsed = Number.parseInt(raw || "0", 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  function writeBestScore(score) {
    try {
      window.localStorage.setItem(STORAGE_KEY_BEST, String(Math.floor(score)));
    } catch {
      // Ignore storage errors (e.g. restricted private/file modes)
    }
  }

  function readUnlockedLevel() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_UNLOCK);
      const parsed = Number.parseInt(raw || "1", 10);
      return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, LEVELS.length) : 1;
    } catch {
      return 1;
    }
  }

  function writeUnlockedLevel(level) {
    try {
      window.localStorage.setItem(STORAGE_KEY_UNLOCK, String(clamp(Math.floor(level), 1, LEVELS.length)));
    } catch {
      // Ignore storage errors
    }
  }

  /* ------------------------------------------------------------------------
   * 7. Main Game Controller
   * ------------------------------------------------------------------------ */
  class FinalCoordinatesGame {
    constructor() {
      this.canvas = document.getElementById("game-canvas");
      this.ctx = this.canvas.getContext("2d");

      this.state = new StateManager(GAME_STATES.MENU);
      this.audio = new AudioFX();

      // Viewport & coordinate projection (updated on resize)
      this.viewWidth = window.innerWidth;
      this.viewHeight = window.innerHeight;
      this.dpr = 1;
      this.worldScale = 1;
      this.offsetX = 0;
      this.offsetY = 0;

      this.input = new InputHandler(this.canvas, (sx, sy) => this.screenToWorld(sx, sy));
      this.input.setActionCallback((code) => this.handleGlobalKey(code));

      // Game progression data
      this.levelIndex = 0;
      this.unlockedLevel = readUnlockedLevel();
      this.score = 0;
      this.bestScore = readBestScore();
      this.totalRunTime = 0;
      this.levelTime = 0;
      this.lastTimeBonus = 0;
      this.isPaused = false;
      this.elapsed = 0;
      this.shakeTime = 0;
      this.shakeIntensity = 0;
      this.radarAngle = 0;

      // Active entities
      this.player = null;
      this.beacons = [];
      this.obstacles = [];
      this.patrols = [];
      this.mines = [];
      this.beams = [];
      this.hazardCells = [];
      this.spills = [];
      this.gate = null;
      this.particles = [];
      this.rings = [];
      this.afterimages = [];
      this.wisps = [];
      this.floatingTexts = [];
      this.toastTimer = 0;
      this.selectedCell = null;
      this.tutorialDismissed = false;
      this.tutorialHasMoved = false;
      this.menuPingTimer = 0.2;
      this.menuPings = [];
      this.stars = this.createStarfield(110);
      this.motes = this.createFacilityMotes(48);
      this.mistClouds = this.createMistClouds(6);

      // Loop tracking
      this.lastFrameTs = 0;
      this.rafId = null;

      // Bind DOM elements & events
      this.cacheUI();
      this.bindUI();
      this.state.onChange((next, prev, payload) => this.handleStateChange(next, prev, payload));

      // Load initial sector backdrop for live menu canvas
      this.loadLevel(0, true);
      this.updateHUD();
      this.syncOverlays();
      this.resizeCanvas();

      window.addEventListener("resize", () => this.resizeCanvas());
      if (typeof ResizeObserver !== "undefined") {
        this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
        this.resizeObserver.observe(document.getElementById("game-shell"));
      }

      this.lastFrameTs = performance.now();
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    cacheUI() {
      this.ui = {
        hud: document.getElementById("hud"),
        hudSector: document.getElementById("hud-sector"),
        hudCoord: document.getElementById("hud-coord"),
        hudBeacons: document.getElementById("hud-beacons"),
        hudHull: document.getElementById("hud-hull"),
        hudScore: document.getElementById("hud-score"),
        hudTime: document.getElementById("hud-time"),
        clueToast: document.getElementById("clue-toast"),
        clueToastTag: document.getElementById("clue-toast-tag"),
        clueToastText: document.getElementById("clue-toast-text"),
        cluesPanel: document.getElementById("clues-panel"),
        cluesPanelCount: document.getElementById("clues-panel-count"),
        cluesPanelList: document.getElementById("clues-panel-list"),
        cluesDeductionStatus: document.getElementById("clues-deduction-status"),
        selectionBar: document.getElementById("selection-bar"),
        selectionCell: document.getElementById("selection-cell"),
        btnConfirmDest: document.getElementById("btn-confirm-dest"),
        btnCancelDest: document.getElementById("btn-cancel-dest"),
        tutorialBanner: document.getElementById("tutorial-banner"),
        tutorialStepTag: document.getElementById("tutorial-step-tag"),
        tutorialStepText: document.getElementById("tutorial-step-text"),
        btnSkipTutorial: document.getElementById("btn-skip-tutorial"),
        btnMute: document.getElementById("btn-mute"),
        muteLabel: document.getElementById("mute-label"),
        btnPause: document.getElementById("btn-pause"),
        pauseLabel: document.getElementById("pause-label"),
        pauseOverlay: document.getElementById("pause-overlay"),

        overlays: {
          [GAME_STATES.MENU]: document.getElementById("overlay-menu"),
          [GAME_STATES.LEVEL_COMPLETE]: document.getElementById("overlay-level-complete"),
          [GAME_STATES.GAME_OVER]: document.getElementById("overlay-game-over"),
          [GAME_STATES.VICTORY]: document.getElementById("overlay-victory"),
        },

        menuBestScore: document.getElementById("menu-best-score"),
        menuSectorCount: document.getElementById("menu-sector-count"),
        btnMenuHelp: document.getElementById("btn-menu-help"),
        menuHelpDrawer: document.getElementById("menu-help-drawer"),
        levelCards: document.querySelectorAll(".level-card[data-level-index]"),

        lcSectorNum: document.getElementById("lc-sector-num"),
        lcSubtitle: document.getElementById("lc-subtitle"),
        lcCoord: document.getElementById("lc-coord"),
        lcTime: document.getElementById("lc-time"),
        lcBonus: document.getElementById("lc-bonus"),
        lcScore: document.getElementById("lc-score"),
        btnNextLevel: document.getElementById("btn-next-level"),

        goSector: document.getElementById("go-sector"),
        goScore: document.getElementById("go-score"),
        goBest: document.getElementById("go-best"),

        vicScore: document.getElementById("vic-score"),
        vicTime: document.getElementById("vic-time"),
        vicBest: document.getElementById("vic-best"),
      };

      this.ui.menuSectorCount.textContent = String(LEVELS.length).padStart(2, "0");
      this.ui.menuBestScore.textContent = formatScore(this.bestScore);
    }

    bindUI() {
      const click = (id, fn) => {
        document.getElementById(id).addEventListener("click", () => {
          this.audio.unlock();
          this.audio.playClick();
          fn();
        });
      };

      click("btn-start", () => this.startNewGame());
      click("btn-next-level", () => this.startNextLevel());
      click("btn-lc-menu", () => this.goToMenu());
      click("btn-retry-level", () => this.retryCurrentLevel());
      click("btn-go-menu", () => this.goToMenu());
      click("btn-play-again", () => this.startNewGame());
      click("btn-vic-menu", () => this.goToMenu());
      click("btn-resume", () => this.setPaused(false));
      click("btn-pause-restart", () => {
        this.isPaused = false;
        this.loadLevel(this.levelIndex, false);
        this.input.clear();
        this.syncOverlays();
      });
      click("btn-pause-menu", () => this.goToMenu());
      click("btn-confirm-dest", () => this.confirmSelectedDestination());
      click("btn-cancel-dest", () => this.cancelSelectedDestination());
      click("btn-skip-tutorial", () => {
        this.tutorialDismissed = true;
        this.updateTutorial();
      });

      this.canvas.addEventListener("click", (e) => {
        if (!this.state.is(GAME_STATES.PLAYING) || this.isPaused) return;
        const rect = this.canvas.getBoundingClientRect();
        const world = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        const found = CoordinateSystem.identify(world.x, world.y, this.getGridMetrics());
        if (!found.inBounds) return;
        this.audio.unlock();
        this.audio.playClick();
        this.selectDestinationCell(found.col, found.row);
      });

      if (this.ui.btnMenuHelp && this.ui.menuHelpDrawer) {
        this.ui.btnMenuHelp.addEventListener("click", () => {
          this.audio.unlock();
          this.audio.playClick();
          const isHidden = this.ui.menuHelpDrawer.classList.toggle("hidden");
          this.ui.btnMenuHelp.setAttribute("aria-expanded", String(!isHidden));
        });
      }

      if (this.ui.levelCards && this.ui.levelCards.length > 0) {
        this.ui.levelCards.forEach((card) => {
          card.addEventListener("click", () => {
            this.audio.unlock();
            this.audio.playClick();
            const idx = Number.parseInt(card.getAttribute("data-level-index") || "0", 10);
            if (idx + 1 > this.unlockedLevel) return;
            this.startLevel(Number.isFinite(idx) ? idx : 0);
          });
        });
      }

      this.ui.btnPause.addEventListener("click", () => {
        this.audio.unlock();
        this.audio.playClick();
        if (this.state.is(GAME_STATES.PLAYING)) {
          this.setPaused(!this.isPaused);
        }
      });

      this.ui.btnMute.addEventListener("click", () => {
        this.audio.unlock();
        const muted = this.audio.toggleMute();
        this.ui.btnMute.setAttribute("aria-pressed", String(muted));
        this.ui.muteLabel.textContent = muted ? "SFX OFF" : "SFX ON";
        if (!muted) this.audio.playClick();
      });
    }

    handleGlobalKey(code, event) {
      this.audio.unlock();

      if (code === "KeyM") {
        const muted = this.audio.toggleMute();
        this.ui.btnMute.setAttribute("aria-pressed", String(muted));
        this.ui.muteLabel.textContent = muted ? "SFX OFF" : "SFX ON";
        return;
      }

      if (this.state.is(GAME_STATES.PLAYING)) {
        if (code === "KeyP" || code === "Escape") {
          this.setPaused(!this.isPaused);
        }
        return;
      }

      if (event && event.target && event.target.tagName === "BUTTON") {
        if (code === "Enter") return;
      }

      if (code === "Enter" || code === "Space") {
        if (this.state.is(GAME_STATES.MENU)) {
          this.audio.playClick();
          this.startNewGame();
        } else if (this.state.is(GAME_STATES.LEVEL_COMPLETE)) {
          this.audio.playClick();
          this.startNextLevel();
        } else if (this.state.is(GAME_STATES.GAME_OVER)) {
          this.audio.playClick();
          this.retryCurrentLevel();
        } else if (this.state.is(GAME_STATES.VICTORY)) {
          this.audio.playClick();
          this.startNewGame();
        }
      }
    }

    /* ------------------------------------------------------------------------
     * Responsive Canvas Setup & Coordinate Projection
     * ------------------------------------------------------------------------ */
    resizeCanvas() {
      const shell = document.getElementById("game-shell");
      const rect = shell.getBoundingClientRect();
      this.viewWidth = Math.max(320, Math.floor(rect.width));
      this.viewHeight = Math.max(240, Math.floor(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.canvas.width = Math.round(this.viewWidth * this.dpr);
      this.canvas.height = Math.round(this.viewHeight * this.dpr);
      this.canvas.style.width = `${this.viewWidth}px`;
      this.canvas.style.height = `${this.viewHeight}px`;

      const scaleX = this.viewWidth / WORLD_WIDTH;
      const scaleY = this.viewHeight / WORLD_HEIGHT;
      this.worldScale = Math.min(scaleX, scaleY);
      this.offsetX = (this.viewWidth - WORLD_WIDTH * this.worldScale) * 0.5;
      this.offsetY = (this.viewHeight - WORLD_HEIGHT * this.worldScale) * 0.5;
    }

    screenToWorld(sx, sy) {
      return {
        x: (sx - this.offsetX) / this.worldScale,
        y: (sy - this.offsetY) / this.worldScale,
      };
    }

    /* ------------------------------------------------------------------------
     * State Transitions & Progression Actions
     * ------------------------------------------------------------------------ */
    startNewGame() {
      this.startLevel(0);
    }

    startLevel(index) {
      const targetIndex = clamp(index, 0, LEVELS.length - 1);
      this.score = 0;
      this.totalRunTime = 0;
      this.levelIndex = targetIndex;
      this.isPaused = false;
      this.loadLevel(targetIndex, false);
      this.input.clear();
      this.state.setState(GAME_STATES.PLAYING, { reason: "start_level", level: targetIndex + 1 });
    }

    startNextLevel() {
      if (!this.state.is(GAME_STATES.LEVEL_COMPLETE)) return;
      if (this.levelIndex + 1 < LEVELS.length) {
        this.levelIndex += 1;
        this.isPaused = false;
        this.loadLevel(this.levelIndex, false);
        this.input.clear();
        this.state.setState(GAME_STATES.PLAYING, { reason: "next_level" });
      } else {
        this.startNewGame();
      }
    }

    retryCurrentLevel() {
      if (!this.state.is(GAME_STATES.GAME_OVER)) return;
      this.isPaused = false;
      this.loadLevel(this.levelIndex, false);
      this.input.clear();
      this.state.setState(GAME_STATES.PLAYING, { reason: "retry_level" });
    }

    goToMenu() {
      this.isPaused = false;
      this.input.clear();
      this.loadLevel(0, true);
      this.state.setState(GAME_STATES.MENU, { reason: "menu" });
    }

    setPaused(paused) {
      if (!this.state.is(GAME_STATES.PLAYING)) return;
      this.isPaused = paused;
      this.ui.pauseOverlay.classList.toggle("hidden", !paused);
      this.ui.pauseLabel.textContent = paused ? "RESUME" : "PAUSE";
      if (paused) this.input.clear();
    }

    handleStateChange(next) {
      if (next !== GAME_STATES.PLAYING) {
        this.isPaused = false;
        this.input.clear();
      }
      this.updateBestScore();
      this.updateHUD();
      this.syncOverlays();
    }

    syncOverlays() {
      const current = this.state.current;
      for (const [key, element] of Object.entries(this.ui.overlays)) {
        element.classList.toggle("hidden", key !== current);
      }

      const playing = current === GAME_STATES.PLAYING;
      this.ui.hud.classList.toggle("hidden", !playing);
      this.ui.cluesPanel.classList.toggle("hidden", !playing);
      this.ui.btnPause.classList.toggle("hidden", !playing);
      this.ui.pauseOverlay.classList.toggle("hidden", !(playing && this.isPaused));
      this.ui.pauseLabel.textContent = this.isPaused ? "RESUME" : "PAUSE";
      if (!playing) {
        this.toastTimer = 0;
        this.ui.clueToast.classList.add("hidden");
        this.selectedCell = null;
        this.ui.selectionBar.classList.add("hidden");
      }

      this.ui.menuBestScore.textContent = formatScore(this.bestScore);

      if (this.ui.levelCards && this.ui.levelCards.length > 0) {
        this.ui.levelCards.forEach((card) => {
          const idx = Number.parseInt(card.getAttribute("data-level-index") || "0", 10);
          const locked = idx + 1 > this.unlockedLevel;
          card.classList.toggle("is-locked", locked);
          card.disabled = locked;
          card.setAttribute("aria-disabled", String(locked));
        });
      }

      if (current === GAME_STATES.LEVEL_COMPLETE) {
        const lvl = LEVELS[this.levelIndex];
        const destCell = this.gate ? this.worldToCell(this.gate.x, this.gate.y) : null;
        const destLabel = destCell ? this.cellLabel(destCell.col, destCell.row) : (lvl.destCoord || "--");
        const nextNum = Math.min(lvl.id + 1, LEVELS.length);
        const nextName = LEVELS[nextNum - 1] ? LEVELS[nextNum - 1].name : "Next Sector";
        this.ui.lcSectorNum.textContent = String(lvl.id).padStart(2, "0");
        this.ui.lcSubtitle.textContent = `${lvl.name} (${lvl.code}) cleared! Level ${nextNum} (${nextName}) is now unlocked.`;
        if (this.ui.lcCoord) this.ui.lcCoord.textContent = destLabel;
        this.ui.lcTime.textContent = formatTime(this.levelTime);
        this.ui.lcBonus.textContent = `+${this.lastTimeBonus}`;
        this.ui.lcScore.textContent = formatScore(this.score);
        if (this.ui.btnNextLevel) {
          this.ui.btnNextLevel.textContent = `START LEVEL ${nextNum}`;
        }
      } else if (current === GAME_STATES.GAME_OVER) {
        this.ui.goSector.textContent = `${String(this.levelIndex + 1).padStart(2, "0")}/${String(LEVELS.length).padStart(2, "0")}`;
        this.ui.goScore.textContent = formatScore(this.score);
        this.ui.goBest.textContent = formatScore(this.bestScore);
      } else if (current === GAME_STATES.VICTORY) {
        this.ui.vicScore.textContent = formatScore(this.score);
        this.ui.vicTime.textContent = formatTime(this.totalRunTime);
        this.ui.vicBest.textContent = formatScore(this.bestScore);
      }
    }

    updateBestScore() {
      if (this.score > this.bestScore) {
        this.bestScore = Math.floor(this.score);
        writeBestScore(this.bestScore);
      }
    }

    /* ------------------------------------------------------------------------
     * Sector & Entity Initialization
     * ------------------------------------------------------------------------ */
    createStarfield(count) {
      const stars = [];
      for (let i = 0; i < count; i += 1) {
        const roll = Math.random();
        stars.push({
          x: Math.random(),
          y: Math.random(),
          size: 0.7 + Math.random() * 1.9,
          speed: 0.003 + Math.random() * 0.011,
          alpha: 0.22 + Math.random() * 0.58,
          tint: roll > 0.72 ? "#38f2ff" : roll > 0.5 ? "#57f2c2" : "#cdeeff",
        });
      }
      return stars;
    }

    createFacilityMotes(count) {
      const motes = [];
      for (let i = 0; i < count; i += 1) {
        const isGold = i % 3 === 0;
        motes.push({
          x: Math.random() * WORLD_WIDTH,
          y: Math.random() * WORLD_HEIGHT,
          vx: (Math.random() - 0.5) * 14,
          vy: -6 - Math.random() * 14,
          size: 1.5 + Math.random() * 2.4,
          phase: Math.random() * Math.PI * 2,
          color: isGold ? "#ffd166" : "#38f2ff",
          alpha: isGold ? 0.5 : 0.34,
        });
      }
      return motes;
    }

    createMistClouds(count) {
      const clouds = [];
      for (let i = 0; i < count; i += 1) {
        clouds.push({
          x: Math.random(),
          y: Math.random(),
          rx: 0.22 + Math.random() * 0.22,
          speed: 0.004 + Math.random() * 0.006,
          phase: Math.random() * Math.PI * 2,
          hue: i % 2 === 0 ? "rgba(11, 66, 56, 0.24)" : "rgba(12, 48, 72, 0.22)",
        });
      }
      return clouds;
    }

    getGridMetrics() {
      const left = ARENA_MARGIN;
      const top = ARENA_MARGIN + 14;
      const width = WORLD_WIDTH - ARENA_MARGIN * 2;
      const height = WORLD_HEIGHT - ARENA_MARGIN * 2 - 14;
      const cols = 8;
      const rows = 8;
      return {
        left,
        top,
        width,
        height,
        cols,
        rows,
        cellW: width / cols,
        cellH: height / rows,
      };
    }

    cellToWorld(col, row) {
      return CoordinateSystem.gridToWorld(col, row, this.getGridMetrics());
    }

    worldToCell(x, y) {
      const found = CoordinateSystem.worldToGrid(x, y, this.getGridMetrics());
      return { col: found.col, row: found.row };
    }

    cellLabel(col, row) {
      return CoordinateSystem.toLabel(col, row) || "--";
    }

    isCellBlocked(col, row) {
      if (!CoordinateSystem.isValidCell(col, row)) return true;
      const cellCenter = this.cellToWorld(col, row);
      for (const obs of this.obstacles) {
        if (Math.hypot(cellCenter.x - obs.x, cellCenter.y - obs.y) < obs.radius + 14) {
          return true;
        }
      }
      return false;
    }

    loadLevel(index, keepPreview) {
      const data = LEVELS[clamp(index, 0, LEVELS.length - 1)];
      this.levelTime = 0;
      this.particles = [];
      this.rings = [];
      this.afterimages = [];
      this.wisps = [];
      this.floatingTexts = [];
      this.toastTimer = 0;
      this.selectedCell = null;
      this.tutorialDismissed = false;
      this.tutorialHasMoved = false;
      if (this.ui && this.ui.clueToast) {
        this.ui.clueToast.classList.add("hidden");
      }
      if (this.ui && this.ui.selectionBar) {
        this.ui.selectionBar.classList.add("hidden");
      }

      const startParsed = data.playerStartCoord ? CoordinateSystem.parse(data.playerStartCoord) : null;
      const startCell = startParsed
        ? { col: startParsed.col, row: startParsed.row }
        : this.worldToCell(data.playerStart.x, data.playerStart.y);
      const startPos = this.cellToWorld(startCell.col, startCell.row);
      this.levelTimeLimit = Number.isFinite(data.timeLimit) ? data.timeLimit : null;

      this.player = {
        col: startCell.col,
        row: startCell.row,
        targetCol: startCell.col,
        targetRow: startCell.row,
        startX: startPos.x,
        startY: startPos.y,
        targetX: startPos.x,
        targetY: startPos.y,
        moveProgress: 1,
        moveDuration: 0.16,
        isMoving: false,
        x: startPos.x,
        y: startPos.y,
        vx: 0,
        vy: 0,
        angle: 0,
        radius: 17,
        hull: 3,
        maxHull: 3,
        invulnTimer: keepPreview ? 0 : 0.8,
        dashTimer: 0,
        dashCooldown: 0,
        trailTimer: 0,
        ghostTimer: 0,
        stridePhase: 0,
      };

      this.beacons = data.beacons.map((b, i) => {
        const parsed = b.coord ? CoordinateSystem.parse(b.coord) : null;
        const cell = parsed ? { col: parsed.col, row: parsed.row } : this.worldToCell(b.x, b.y);
        const pos = parsed ? this.cellToWorld(cell.col, cell.row) : { x: b.x, y: b.y };
        return {
          x: pos.x,
          y: pos.y,
          col: cell.col,
          row: cell.row,
          cellLabel: this.cellLabel(cell.col, cell.row),
          code: b.code,
          log: b.log || "Coordinate anomaly recorded.",
          radius: 17,
          collected: false,
          pulse: i * 1.1,
        };
      });

      this.obstacles = data.obstacles.map((o) => ({
        x: o.x,
        y: o.y,
        radius: o.radius,
        label: o.label || "NODE",
      }));

      this.spills = (data.spills || []).map((sp) => ({ ...sp }));
      this.hazardCells = (data.hazardCells || [])
        .map((label) => CoordinateSystem.parse(label))
        .filter(Boolean);

      this.patrols = data.patrols.map((p) => ({
        ...p,
        t: p.phase,
        x: p.x1,
        y: p.y1,
      }));

      this.mines = data.mines.map((m) => ({
        ...m,
        phase: m.pulseOffset,
      }));

      this.beams = data.beams.map((beam) => ({
        ...beam,
        currentAngle: beam.angle,
      }));

      const destParsed = data.destCoord ? CoordinateSystem.parse(data.destCoord) : null;
      const gatePos = destParsed
        ? this.cellToWorld(destParsed.col, destParsed.row)
        : { x: data.gate.x, y: data.gate.y };

      this.gate = {
        x: gatePos.x,
        y: gatePos.y,
        radius: data.gate.radius,
        open: false,
        pulse: 0,
      };

      const destCell = this.worldToCell(this.gate.x, this.gate.y);
      this.beacons.forEach((b, i) => {
        const constraint = CoordinateDeduction.buildConstraintClue(b, i, destCell);
        b.constraintType = constraint.type || "log";
        b.hintText = constraint.hintText;
        b.test = constraint.test;
      });

      this.renderCluesPanel();
      this.updateTutorial();
      this.updateHUD();
    }

    /* ------------------------------------------------------------------------
     * Main Loop
     * ------------------------------------------------------------------------ */
    loop(timestamp) {
      const rawDt = (timestamp - this.lastFrameTs) / 1000;
      this.lastFrameTs = timestamp;
      const dt = Math.min(Math.max(rawDt, 0), MAX_DELTA);

      this.update(dt);
      this.render();

      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    update(dt) {
      this.elapsed += dt;
      this.radarAngle = (this.radarAngle + dt * 0.65) % (Math.PI * 2);
      this.state.tick(dt);

      // Gentle ambient star drift & deep green mist on all screens
      for (const s of this.stars) {
        s.x -= s.speed * dt;
        if (s.x < 0) {
          s.x = 1;
          s.y = Math.random();
        }
      }

      for (const c of this.mistClouds) {
        c.x += c.speed * dt;
        if (c.x > 1.35) {
          c.x = -0.35;
          c.y = Math.random();
        }
      }

      for (const m of this.motes) {
        m.phase += dt * 1.8;
        m.x += (m.vx + Math.sin(m.phase) * 8) * dt;
        m.y += m.vy * dt;
        if (m.y < -10) {
          m.y = WORLD_HEIGHT + 10;
          m.x = Math.random() * WORLD_WIDTH;
        }
        if (m.x < -10) m.x = WORLD_WIDTH + 10;
        if (m.x > WORLD_WIDTH + 10) m.x = -10;
      }

      if (this.toastTimer > 0) {
        this.toastTimer = Math.max(0, this.toastTimer - dt);
        if (this.toastTimer === 0) {
          this.ui.clueToast.classList.add("hidden");
        }
      }

      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - dt);
      }

      // Animate world ambience even behind MENU/end screens
      this.updateWorldEntities(dt);
      this.updateMenuPings(dt);
      if (this.state.is(GAME_STATES.VICTORY) && Math.random() < dt * 2.2) {
        const vx = 160 + Math.random() * (WORLD_WIDTH - 320);
        const vy = 140 + Math.random() * (WORLD_HEIGHT - 280);
        const color = Math.random() > 0.5 ? "#ffd166" : "#38f2ff";
        this.spawnBurst(vx, vy, color, 16, 180);
      }
      this.updateParticles(dt);
      this.updateEffects(dt);
      this.updateFloatingTexts(dt);

      if (!this.state.is(GAME_STATES.PLAYING) || this.isPaused) {
        return;
      }

      this.levelTime += dt;
      this.totalRunTime += dt;
      if (this.levelTimeLimit !== null && this.levelTime >= this.levelTimeLimit) {
        this.levelTime = this.levelTimeLimit;
        this.updateBestScore();
        this.audio.playGameOver();
        this.state.setState(GAME_STATES.GAME_OVER, {
          sector: this.levelIndex + 1,
          score: this.score,
          reason: "timeout",
        });
        return;
      }
      this.updatePlayer(dt);
      this.checkCollisions();
      this.updateTutorial();
      this.updateHUD();
    }

    updateWorldEntities(dt) {
      for (const b of this.beacons) {
        b.pulse += dt * 3.2;
      }

      for (const p of this.patrols) {
        const dx = p.x2 - p.x1;
        const dy = p.y2 - p.y1;
        const dist = Math.max(1, Math.hypot(dx, dy));
        p.t += (p.speed / dist) * dt;
        const wave = 0.5 - 0.5 * Math.cos(p.t * Math.PI);
        p.x = p.x1 + dx * wave;
        p.y = p.y1 + dy * wave;
      }

      for (const m of this.mines) {
        m.phase += dt * 2.8;
      }

      for (const beam of this.beams) {
        beam.currentAngle += beam.angularSpeed * dt;
      }

      if (this.gate) {
        this.gate.pulse += dt * (this.gate.open ? 4.2 : 1.6);
      }
    }

    updatePlayer(dt) {
      const p = this.player;
      const g = this.getGridMetrics();

      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      p.dashTimer = Math.max(0, p.dashTimer - dt);

      // Consume queued single-cell step when idle
      if (!p.isMoving) {
        const step = this.input.consumeStep();
        if (step) {
          const nextCol = p.col + step.dc;
          const nextRow = p.row + step.dr;

          // Update facing angle smoothly toward requested direction
          p.angle = lerpAngle(p.angle, Math.atan2(step.dr, step.dc), 0.72);

          // Prevent movement outside the 8x8 arena or into solid walls/obstacles
          if (nextCol < 0 || nextCol >= g.cols || nextRow < 0 || nextRow >= g.rows) {
            this.addShake(0.06, 2);
            this.addFloatingText(p.x, p.y - 26, "ARENA EDGE", "#38f2ff");
          } else if (this.isCellBlocked(nextCol, nextRow)) {
            this.audio.playHit();
            this.addShake(0.06, 2.5);
            this.addFloatingText(p.x, p.y - 26, "WALL BLOCKED", "#ffd166");
          } else {
            const dest = this.cellToWorld(nextCol, nextRow);
            const isDash = this.input.consumeDash() && p.dashCooldown <= 0;
            p.targetCol = nextCol;
            p.targetRow = nextRow;
            p.startX = p.x;
            p.startY = p.y;
            p.targetX = dest.x;
            p.targetY = dest.y;
            p.moveProgress = 0;
            p.moveDuration = isDash ? 0.095 : 0.165;
            p.isMoving = true;

            if (isDash) {
              p.dashTimer = 0.18;
              p.dashCooldown = 1.05;
              p.invulnTimer = Math.max(p.invulnTimer, 0.22);
              this.audio.playDash();
              this.spawnRing(p.x, p.y, "#38f2ff", 14, 72, 0.32, 3);
            }
          }
        } else if (this.input.consumeDash() && p.dashCooldown <= 0) {
          // Allow standalone pulse boost in place facing direction
          const dc = Math.round(Math.cos(p.angle));
          const dr = Math.round(Math.sin(p.angle));
          const nextCol = clamp(p.col + dc, 0, g.cols - 1);
          const nextRow = clamp(p.row + dr, 0, g.rows - 1);
          if (nextCol !== p.col || nextRow !== p.row) {
            const dest = this.cellToWorld(nextCol, nextRow);
            p.targetCol = nextCol;
            p.targetRow = nextRow;
            p.startX = p.x;
            p.startY = p.y;
            p.targetX = dest.x;
            p.targetY = dest.y;
            p.moveProgress = 0;
            p.moveDuration = 0.095;
            p.isMoving = true;
            p.dashTimer = 0.18;
            p.dashCooldown = 1.05;
            p.invulnTimer = Math.max(p.invulnTimer, 0.22);
            this.audio.playDash();
            this.spawnRing(p.x, p.y, "#38f2ff", 14, 72, 0.32, 3);
          }
        }
      }

      // Smooth ease-out interpolation from current cell to target cell
      if (p.isMoving) {
        p.moveProgress = Math.min(1, p.moveProgress + dt / p.moveDuration);
        const ease = 1 - Math.pow(1 - p.moveProgress, 3);
        const prevX = p.x;
        const prevY = p.y;
        p.x = p.startX + (p.targetX - p.startX) * ease;
        p.y = p.startY + (p.targetY - p.startY) * ease;
        p.vx = (p.x - prevX) / Math.max(0.001, dt);
        p.vy = (p.y - prevY) / Math.max(0.001, dt);
        p.stridePhase += dt * 18;
        p.angle = lerpAngle(p.angle, Math.atan2(p.targetY - p.startY, p.targetX - p.startX), 1 - Math.exp(-20 * dt));

        // Subtle cyan step trail particles
        p.trailTimer -= dt;
        if (p.trailTimer <= 0) {
          p.trailTimer = p.dashTimer > 0 ? 0.015 : 0.04;
          this.particles.push({
            x: p.x + (Math.random() - 0.5) * 8,
            y: p.y + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 28,
            vy: (Math.random() - 0.5) * 28,
            life: 0.26,
            maxLife: 0.26,
            size: p.dashTimer > 0 ? 4.8 : 2.8,
            color: p.dashTimer > 0 ? "#ffd166" : "#38f2ff",
          });
        }

        if (p.dashTimer > 0) {
          p.ghostTimer -= dt;
          if (p.ghostTimer <= 0) {
            p.ghostTimer = 0.028;
            this.afterimages.push({
              x: p.x,
              y: p.y,
              angle: p.angle,
              life: 0.26,
              maxLife: 0.26,
            });
          }
        }

        if (p.moveProgress >= 1) {
          p.col = p.targetCol;
          p.row = p.targetRow;
          p.x = p.targetX;
          p.y = p.targetY;
          p.vx = 0;
          p.vy = 0;
          p.isMoving = false;
          this.tutorialHasMoved = true;
        }
      } else {
        p.vx = 0;
        p.vy = 0;
      }
    }

    checkCollisions() {
      const p = this.player;

      // 1. Golden coordinate clues
      let lockedCount = 0;
      for (const b of this.beacons) {
        if (b.collected) {
          lockedCount += 1;
          continue;
        }
        const dist = Math.hypot(p.x - b.x, p.y - b.y);
        if (dist <= p.radius + b.radius + 8) {
          b.collected = true;
          lockedCount += 1;
          const pts = 150;
          this.score += pts;
          this.audio.playBeacon(lockedCount);
          this.spawnRing(b.x, b.y, "#ffd166", 12, 92, 0.52, 3.2);
          this.spawnRing(b.x, b.y, "#38f2ff", 8, 60, 0.4, 2);
          this.spawnBurst(b.x, b.y, "#ffd166", 20, 240);
          this.spawnBurst(b.x, b.y, "#fff3b8", 10, 140);
          this.spawnClueWisp(b.x, b.y, this.gate.x, this.gate.y);
          this.addFloatingText(b.x, b.y - 24, `CLUE ${b.code} +${pts}`, "#ffd166");
          const intel = this.getDestinationIntel(b);
          b.intel = intel;
          this.showClueToast(b.code, intel);
          this.renderCluesPanel();
        }
      }

      // Open extraction airlock when all golden clues are recovered
      if (!this.gate.open && lockedCount === this.beacons.length) {
        this.gate.open = true;
        this.audio.playGateOpen();
        this.addShake(0.16, 5);
        this.spawnRing(this.gate.x, this.gate.y, "#ffd166", 20, 130, 0.7, 4);
        this.spawnRing(this.gate.x, this.gate.y, "#38f2ff", 14, 96, 0.55, 2.5);
        this.spawnBurst(this.gate.x, this.gate.y, "#ffd166", 34, 270);
        this.addFloatingText(this.gate.x, this.gate.y - 54, "AIRLOCK UNSEALED", "#38f2ff");
      }

      // 2. Extraction gate completion check
      if (this.gate.open) {
        const distGate = Math.hypot(p.x - this.gate.x, p.y - this.gate.y);
        if (distGate <= this.gate.radius + p.radius * 0.45) {
          this.completeCurrentLevel();
          return;
        }
      }

      // 3. Hazards (only when not invulnerable)
      if (p.invulnTimer > 0) return;

      for (const patrol of this.patrols) {
        if (Math.hypot(p.x - patrol.x, p.y - patrol.y) < p.radius + patrol.radius - 2) {
          this.damagePlayer(patrol.x, patrol.y);
          return;
        }
      }

      for (const mine of this.mines) {
        if (Math.hypot(p.x - mine.x, p.y - mine.y) < p.radius + mine.radius - 2) {
          this.damagePlayer(mine.x, mine.y);
          return;
        }
      }

      for (const beam of this.beams) {
        const dx = Math.cos(beam.currentAngle) * beam.length;
        const dy = Math.sin(beam.currentAngle) * beam.length;
        const d = distToSegment(p.x, p.y, beam.cx - dx, beam.cy - dy, beam.cx + dx, beam.cy + dy);
        if (d < p.radius + 5) {
          this.damagePlayer(beam.cx, beam.cy);
          return;
        }
      }

      // Dangerous floor cells (reduce player lives when entered)
      for (const hz of this.hazardCells) {
        if (p.col === hz.col && p.row === hz.row) {
          const pos = this.cellToWorld(hz.col, hz.row);
          this.damagePlayer(pos.x, pos.y);
          return;
        }
      }
    }

    damagePlayer(srcX, srcY) {
      const p = this.player;
      p.hull -= 1;
      p.invulnTimer = 1.45;
      this.score = Math.max(0, this.score - 50);
      this.audio.playHit();
      this.addShake(0.28, 10);
      this.spawnRing(p.x, p.y, "#ff5d73", 12, 88, 0.42, 3.5);
      this.spawnBurst(p.x, p.y, "#ff5d73", 28, 280);
      this.addFloatingText(p.x, p.y - 28, "HULL HIT! -50", "#ff5d73");

      // Knockback impulse away from hazard source
      const dx = p.x - srcX;
      const dy = p.y - srcY;
      const len = Math.max(1, Math.hypot(dx, dy));
      p.vx = (dx / len) * 320;
      p.vy = (dy / len) * 320;

      if (p.hull <= 0) {
        this.updateBestScore();
        this.audio.playGameOver();
        this.state.setState(GAME_STATES.GAME_OVER, {
          sector: this.levelIndex + 1,
          score: this.score,
        });
      }
    }

    completeCurrentLevel() {
      const lvl = LEVELS[this.levelIndex];
      const timeBonus = Math.max(0, Math.round((lvl.parTime - this.levelTime) * 18));
      const hullBonus = this.player.hull * 100;
      this.lastTimeBonus = timeBonus + hullBonus;
      this.score += this.lastTimeBonus;
      if (lvl.id + 1 > this.unlockedLevel && lvl.id + 1 <= LEVELS.length) {
        this.unlockedLevel = lvl.id + 1;
        writeUnlockedLevel(this.unlockedLevel);
      }
      this.updateBestScore();
      this.spawnBurst(this.gate.x, this.gate.y, "#ffd166", 42, 320);

      if (this.levelIndex + 1 >= LEVELS.length) {
        this.audio.playVictory();
        this.state.setState(GAME_STATES.VICTORY, { score: this.score });
      } else {
        this.audio.playLevelComplete();
        this.state.setState(GAME_STATES.LEVEL_COMPLETE, {
          sector: lvl.id,
          bonus: this.lastTimeBonus,
        });
      }
    }

    addShake(duration, intensity) {
      this.shakeTime = Math.max(this.shakeTime, duration);
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    }

    spawnBurst(x, y, color, count, maxSpeed) {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = maxSpeed * (0.28 + Math.random() * 0.72);
        const life = 0.35 + Math.random() * 0.4;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life,
          maxLife: life,
          size: 2.4 + Math.random() * 3.4,
          color,
        });
      }
    }

    spawnRing(x, y, color, startR, endR, duration, lineWidth = 2.5) {
      this.rings.push({
        x,
        y,
        color,
        startR,
        endR,
        life: duration,
        maxLife: duration,
        lineWidth,
      });
    }

    spawnClueWisp(sx, sy, tx, ty) {
      this.wisps.push({
        sx,
        sy,
        tx,
        ty,
        cx: (sx + tx) * 0.5 + (Math.random() - 0.5) * 140,
        cy: (sy + ty) * 0.5 - 90 + (Math.random() - 0.5) * 90,
        life: 0.72,
        maxLife: 0.72,
        trail: [],
      });
    }

    getDestinationIntel(clue) {
      return clue.hintText || clue.log;
    }

    renderCluesPanel() {
      if (!this.ui || !this.ui.cluesPanelList || !this.ui.cluesPanelCount) return;
      const total = this.beacons.length;
      const collected = this.beacons.filter((b) => b.collected);
      this.ui.cluesPanelCount.textContent = `${collected.length}/${total}`;

      if (this.ui.cluesDeductionStatus) {
        const statusEl = this.ui.cluesDeductionStatus;
        statusEl.classList.remove("status-unique", "status-error");
        if (collected.length === 0) {
          statusEl.textContent = "AWAITING CLUES";
        } else {
          const check = CoordinateDeduction.evaluate(collected);
          if (!check.isConsistent) {
            statusEl.textContent = "INCONSISTENT CLUES";
            statusEl.classList.add("status-error");
          } else if (check.isUnique) {
            statusEl.textContent = "UNIQUE DESTINATION LOCKED";
            statusEl.classList.add("status-unique");
          } else {
            statusEl.textContent = `CONSISTENT · ${check.candidateCount} CELLS POSSIBLE`;
          }
        }
      }

      if (collected.length === 0) {
        this.ui.cluesPanelList.innerHTML =
          '<p class="clues-empty">Explore the grid to recover golden clues revealing the final destination.</p>';
        return;
      }

      this.ui.cluesPanelList.innerHTML = collected
        .map(
          (b) => `
            <div class="clue-item">
              <div class="clue-item-head">
                <span>${b.code}</span>
                <span class="clue-item-cell">${b.cellLabel}</span>
              </div>
              <div class="clue-item-text">${b.intel || b.hintText || b.log}</div>
            </div>
          `
        )
        .join("");
    }

    selectDestinationCell(col, row) {
      if (!CoordinateSystem.isValidCell(col, row)) return;
      const label = CoordinateSystem.toLabel(col, row);
      this.selectedCell = { col, row, label };
      this.ui.selectionCell.textContent = label;
      this.ui.selectionBar.classList.remove("hidden");
    }

    cancelSelectedDestination() {
      this.selectedCell = null;
      this.ui.selectionBar.classList.add("hidden");
    }

    confirmSelectedDestination() {
      if (!this.selectedCell || !this.gate || !this.state.is(GAME_STATES.PLAYING)) return;
      const target = this.selectedCell;
      const dest = this.worldToCell(this.gate.x, this.gate.y);
      const pos = this.cellToWorld(target.col, target.row);

      if (target.col === dest.col && target.row === dest.row) {
        this.score += 300;
        this.gate.open = true;
        this.selectedCell = null;
        this.ui.selectionBar.classList.add("hidden");
        this.spawnRing(pos.x, pos.y, "#ffd166", 14, 118, 0.65, 4);
        this.spawnBurst(pos.x, pos.y, "#ffd166", 32, 260);
        this.addFloatingText(pos.x, pos.y - 26, `EXACT MATCH! +300`, "#ffd166");
        this.completeCurrentLevel();
      } else {
        this.audio.playHit();
        this.score = Math.max(0, this.score - 75);
        this.addShake(0.22, 7);
        this.spawnRing(pos.x, pos.y, "#ff5d73", 12, 78, 0.45, 3);
        this.spawnBurst(pos.x, pos.y, "#ff5d73", 18, 180);
        this.addFloatingText(pos.x, pos.y - 24, `WRONG ${target.label} -75`, "#ff5d73");
        this.showClueToast("RETRY", `${target.label} is not the destination. Check your clues and try again.`);
        this.selectedCell = null;
        this.ui.selectionBar.classList.add("hidden");
        this.player.hull = Math.max(0, this.player.hull - 1);
        this.updateHUD();
        if (this.player.hull <= 0) {
          this.updateBestScore();
          this.audio.playGameOver();
          this.state.setState(GAME_STATES.GAME_OVER, {
            sector: this.levelIndex + 1,
            score: this.score,
          });
        }
      }
    }

    updateTutorial() {
      if (!this.ui || !this.ui.tutorialBanner) return;
      const isTutorialLevel = this.state.is(GAME_STATES.PLAYING) && this.levelIndex === 0 && !this.tutorialDismissed;
      if (!isTutorialLevel) {
        this.ui.tutorialBanner.classList.add("hidden");
        return;
      }

      const collected = this.beacons.filter((b) => b.collected).length;
      const total = this.beacons.length;
      let tag = "STEP 1/4";
      let text = "Use WASD or Arrow Keys to move one cell at a time.";

      if (!this.tutorialHasMoved) {
        tag = "STEP 1/4";
        text = "MOVE · Use WASD or Arrow Keys to step across the 8×8 grid.";
      } else if (collected === 0) {
        tag = "STEP 2/4";
        text = "CLUES · Walk onto a golden clue (B2, D3, F6) to collect it.";
      } else if (collected < total) {
        tag = "STEP 3/4";
        text = `PUZZLE · Collect all clues (${collected}/${total}) & read the panel to narrow down the destination.`;
      } else {
        tag = "STEP 4/4";
        text = "DESTINATION · Click your deduced cell & press CONFIRM, or enter the airlock.";
      }

      this.ui.tutorialStepTag.textContent = tag;
      this.ui.tutorialStepText.textContent = text;
      this.ui.tutorialBanner.classList.remove("hidden");
    }

    showClueToast(code, text) {
      this.ui.clueToastTag.textContent = `LOG ${code}`;
      this.ui.clueToastText.textContent = text;
      this.ui.clueToast.classList.remove("hidden");
      this.toastTimer = 4.2;
    }

    addFloatingText(x, y, text, color) {
      this.floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 1.05,
        maxLife: 1.05,
      });
    }

    updateMenuPings(dt) {
      if (this.state.is(GAME_STATES.MENU)) {
        this.menuPingTimer -= dt;
        if (this.menuPingTimer <= 0) {
          this.menuPingTimer = 0.55 + Math.random() * 0.45;
          const col = Math.floor(Math.random() * 8);
          const row = Math.floor(Math.random() * 8);
          const gridW = WORLD_WIDTH - ARENA_MARGIN * 2;
          const gridH = WORLD_HEIGHT - ARENA_MARGIN * 2 - 14;
          const isGold = Math.random() > 0.62;
          this.menuPings.push({
            x: ARENA_MARGIN + (col + 0.5) * (gridW / 8),
            y: ARENA_MARGIN + 14 + (row + 0.5) * (gridH / 8),
            label: `${String.fromCharCode(65 + col)}${row + 1}`,
            color: isGold ? "#ffd166" : "#38f2ff",
            life: 2.2,
            maxLife: 2.2,
          });
          if (this.menuPings.length > 8) this.menuPings.shift();
        }
      }

      for (let i = this.menuPings.length - 1; i >= 0; i -= 1) {
        this.menuPings[i].life -= dt;
        if (this.menuPings[i].life <= 0) this.menuPings.splice(i, 1);
      }
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const pt = this.particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.pow(0.18, dt);
        pt.vy *= Math.pow(0.18, dt);
      }
    }

    updateEffects(dt) {
      for (let i = this.rings.length - 1; i >= 0; i -= 1) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) this.rings.splice(i, 1);
      }

      for (let i = this.afterimages.length - 1; i >= 0; i -= 1) {
        const g = this.afterimages[i];
        g.life -= dt;
        if (g.life <= 0) this.afterimages.splice(i, 1);
      }

      for (let i = this.wisps.length - 1; i >= 0; i -= 1) {
        const w = this.wisps[i];
        w.life -= dt;
        if (w.life <= 0) {
          this.spawnRing(w.tx, w.ty, "#ffd166", 10, 48, 0.35, 2.2);
          this.wisps.splice(i, 1);
          continue;
        }
        const t = 1 - w.life / w.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        const u = 1 - ease;
        const x = u * u * w.sx + 2 * u * ease * w.cx + ease * ease * w.tx;
        const y = u * u * w.sy + 2 * u * ease * w.cy + ease * ease * w.ty;
        w.trail.push({ x, y });
        if (w.trail.length > 14) w.trail.shift();
      }
    }

    updateFloatingTexts(dt) {
      for (let i = this.floatingTexts.length - 1; i >= 0; i -= 1) {
        const ft = this.floatingTexts[i];
        ft.life -= dt;
        if (ft.life <= 0) {
          this.floatingTexts.splice(i, 1);
          continue;
        }
        ft.y -= 36 * dt;
      }
    }

    updateHUD() {
      const total = this.beacons.length;
      const locked = this.beacons.filter((b) => b.collected).length;
      this.ui.hudSector.textContent = `${String(this.levelIndex + 1).padStart(2, "0")}/${String(LEVELS.length).padStart(2, "0")}`;
      if (this.ui.hudCoord && this.player) {
        this.ui.hudCoord.textContent = this.cellLabel(this.player.col, this.player.row);
      }
      this.ui.hudBeacons.textContent = `${locked}/${total}`;
      this.ui.hudScore.textContent = formatScore(this.score);
      const displayTime =
        this.levelTimeLimit !== null
          ? Math.max(0, this.levelTimeLimit - this.levelTime)
          : this.levelTime;
      this.ui.hudTime.textContent = formatTime(displayTime);

      const pips = this.ui.hudHull.querySelectorAll(".pip");
      pips.forEach((pip, idx) => {
        pip.classList.toggle("lost", !this.player || idx >= this.player.hull);
      });
    }

    /* ------------------------------------------------------------------------
     * Rendering Pipeline (DPR-Scaled Full-Bleed Canvas + Logical World Field)
     * ------------------------------------------------------------------------ */
    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // 1. Full-viewport deep-space backdrop & stars
      this.renderBackdrop(ctx);

      // 2. Camera transform to centered logical 1280x720 coordinate sector
      let shakeX = 0;
      let shakeY = 0;
      if (this.shakeTime > 0) {
        const mag = this.shakeIntensity * (this.shakeTime / 0.28);
        shakeX = (Math.random() - 0.5) * mag * 2;
        shakeY = (Math.random() - 0.5) * mag * 2;
      }

      ctx.save();
      ctx.translate(this.offsetX + shakeX, this.offsetY + shakeY);
      ctx.scale(this.worldScale, this.worldScale);

      this.renderArenaGrid(ctx);
      this.renderHazardCells(ctx);
      this.renderSelectedCell(ctx);
      this.renderCoolantSpills(ctx);
      this.renderRadarSweep(ctx);
      this.renderMenuPings(ctx);
      this.renderTargetVector(ctx);
      this.renderGate(ctx);
      this.renderObstacles(ctx);
      this.renderBeacons(ctx);
      this.renderBeams(ctx);
      this.renderMines(ctx);
      this.renderPatrols(ctx);
      this.renderAfterimages(ctx);
      this.renderPlayer(ctx);
      this.renderFacilityMotes(ctx);
      this.renderWisps(ctx);
      this.renderRings(ctx);
      this.renderParticles(ctx);
      this.renderFloatingTexts(ctx);

      ctx.restore();
      ctx.restore();
    }

    renderBackdrop(ctx) {
      // Rich dark navy blending with deep research-facility emerald green
      const grad = ctx.createRadialGradient(
        this.viewWidth * 0.5,
        this.viewHeight * 0.45,
        Math.min(this.viewWidth, this.viewHeight) * 0.08,
        this.viewWidth * 0.5,
        this.viewHeight * 0.5,
        Math.max(this.viewWidth, this.viewHeight) * 0.82
      );
      grad.addColorStop(0, "#0a2a2d");
      grad.addColorStop(0.42, "#071d26");
      grad.addColorStop(0.75, "#051220");
      grad.addColorStop(1, "#030912");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewWidth, this.viewHeight);

      // Drifting deep-green & teal facility haze pools
      for (const c of this.mistClouds) {
        const cx = c.x * this.viewWidth;
        const cy = c.y * this.viewHeight + Math.sin(this.elapsed * 0.35 + c.phase) * 28;
        const radius = c.rx * Math.max(this.viewWidth, this.viewHeight);
        const mg = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        mg.addColorStop(0, c.hue);
        mg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ambient distant signal motes
      for (const s of this.stars) {
        ctx.globalAlpha = s.alpha * (0.72 + 0.28 * Math.sin(this.elapsed * 1.4 + s.x * 20));
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(s.x * this.viewWidth, s.y * this.viewHeight, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    renderArenaGrid(ctx) {
      const left = ARENA_MARGIN;
      const top = ARENA_MARGIN + 14;
      const width = WORLD_WIDTH - ARENA_MARGIN * 2;
      const height = WORLD_HEIGHT - ARENA_MARGIN * 2 - 14;

      // Dark navy + deep green facility floor gradient
      const floorGrad = ctx.createLinearGradient(left, top, left + width, top + height);
      floorGrad.addColorStop(0, "rgba(6, 26, 36, 0.72)");
      floorGrad.addColorStop(0.5, "rgba(6, 34, 30, 0.68)");
      floorGrad.addColorStop(1, "rgba(5, 22, 34, 0.76)");
      ctx.fillStyle = floorGrad;
      ctx.fillRect(left, top, width, height);

      // Subtle watermark blueprint stamp in center floor
      ctx.save();
      ctx.fillStyle = "rgba(56, 242, 255, 0.04)";
      ctx.font = '800 84px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("G0650", WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5 + 8);
      ctx.font = '600 13px "Cascadia Code", Consolas, monospace';
      ctx.fillStyle = "rgba(255, 209, 102, 0.07)";
      const lvl = LEVELS[this.levelIndex];
      ctx.fillText(`COORDINATE RESEARCH FACILITY // ${lvl.code} · ${lvl.name.toUpperCase()}`, WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.5 + 62);
      ctx.restore();

      // Exact 8x8 top-down coordinate grid (Columns A-H, Rows 1-8)
      const cols = 8;
      const rows = 8;
      const cellW = width / cols;
      const cellH = height / rows;

      // Subtle checkerboard tint for top-down spatial clarity
      ctx.fillStyle = "rgba(56, 242, 255, 0.024)";
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if ((r + c) % 2 === 0) {
            ctx.fillRect(left + c * cellW, top + r * cellH, cellW, cellH);
          }
        }
      }

      // Secondary fine sub-grid (half-cell blueprint guides)
      ctx.strokeStyle = "rgba(46, 230, 166, 0.065)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c < cols; c += 1) {
        const mx = left + c * cellW + cellW * 0.5;
        ctx.moveTo(mx, top);
        ctx.lineTo(mx, top + height);
      }
      for (let r = 0; r < rows; r += 1) {
        const my = top + r * cellH + cellH * 0.5;
        ctx.moveTo(left, my);
        ctx.lineTo(left + width, my);
      }
      ctx.stroke();

      // Primary glowing cyan 8x8 grid lines
      ctx.strokeStyle = "rgba(56, 242, 255, 0.34)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let c = 0; c <= cols; c += 1) {
        const x = left + c * cellW;
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + height);
      }
      for (let r = 0; r <= rows; r += 1) {
        const y = top + r * cellH;
        ctx.moveTo(left, y);
        ctx.lineTo(left + width, y);
      }
      ctx.stroke();

      // Luminous cyan intersection crosshair markers
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2.1);
      ctx.strokeStyle = `rgba(56, 242, 255, ${0.42 + pulse * 0.22})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let c = 1; c < cols; c += 1) {
        const x = left + c * cellW;
        for (let r = 1; r < rows; r += 1) {
          const y = top + r * cellH;
          ctx.moveTo(x - 5, y);
          ctx.lineTo(x + 5, y);
          ctx.moveTo(x, y - 5);
          ctx.lineTo(x, y + 5);
        }
      }
      ctx.stroke();

      // Subtle per-cell coordinate watermark (A1 .. H8)
      ctx.fillStyle = "rgba(56, 242, 255, 0.16)";
      ctx.font = '600 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const tag = `${String.fromCharCode(65 + c)}${r + 1}`;
          ctx.fillText(tag, left + c * cellW + 6, top + r * cellH + 5);
        }
      }

      // Clear Column Labels (A-H) along top & bottom edges
      ctx.fillStyle = "rgba(56, 242, 255, 0.9)";
      ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      for (let c = 0; c < cols; c += 1) {
        const label = String.fromCharCode(65 + c);
        const cx = left + c * cellW + cellW * 0.5;
        ctx.textBaseline = "bottom";
        ctx.fillText(label, cx, top - 8);
        ctx.textBaseline = "top";
        ctx.fillText(label, cx, top + height + 8);
      }

      // Clear Row Labels (1-8) along left & right edges
      ctx.textBaseline = "middle";
      for (let r = 0; r < rows; r += 1) {
        const label = String(r + 1);
        const ry = top + r * cellH + cellH * 0.5;
        ctx.textAlign = "right";
        ctx.fillText(label, left - 12, ry);
        ctx.textAlign = "left";
        ctx.fillText(label, left + width + 12, ry);
      }

      // Facility perimeter bulkhead glow frame
      ctx.save();
      ctx.shadowColor = "rgba(56, 242, 255, 0.45)";
      ctx.shadowBlur = 10;
      ctx.strokeStyle = "rgba(56, 242, 255, 0.56)";
      ctx.lineWidth = 2;
      ctx.strokeRect(left, top, width, height);
      ctx.restore();

      // Flickering amber/cyan bulkhead status LEDs along top & bottom edges
      for (let i = 1; i <= 5; i += 1) {
        const lx = left + (width * i) / 6;
        const flicker = Math.sin(this.elapsed * (3 + i * 0.7) + i * 2) > -0.35;
        ctx.fillStyle = flicker ? (i % 2 === 0 ? "#ffd166" : "#38f2ff") : "rgba(255,255,255,0.1)";
        ctx.beginPath();
        ctx.arc(lx, top - 1, 2.4, 0, Math.PI * 2);
        ctx.arc(lx, top + height + 1, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Golden/cyan tactical corner brackets
      const bLen = 26;
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 3.2;
      const corners = [
        [left, top, 1, 1],
        [left + width, top, -1, 1],
        [left, top + height, 1, -1],
        [left + width, top + height, -1, -1],
      ];
      ctx.beginPath();
      for (const [cx, cy, dx, dy] of corners) {
        ctx.moveTo(cx + dx * bLen, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * bLen);
      }
      ctx.stroke();
    }

    renderHazardCells(ctx) {
      if (!this.hazardCells || this.hazardCells.length === 0) return;
      const g = this.getGridMetrics();
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 4.2);

      for (const hz of this.hazardCells) {
        const x = g.left + hz.col * g.cellW;
        const y = g.top + hz.row * g.cellH;
        ctx.save();
        ctx.fillStyle = `rgba(255, 93, 115, ${0.14 + pulse * 0.14})`;
        ctx.strokeStyle = `rgba(255, 93, 115, ${0.62 + pulse * 0.3})`;
        ctx.lineWidth = 2;
        ctx.fillRect(x + 4, y + 4, g.cellW - 8, g.cellH - 8);
        ctx.strokeRect(x + 4, y + 4, g.cellW - 8, g.cellH - 8);

        // Diagonal warning cross lines
        ctx.strokeStyle = "rgba(255, 93, 115, 0.25)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 8);
        ctx.lineTo(x + g.cellW - 8, y + g.cellH - 8);
        ctx.moveTo(x + g.cellW - 8, y + 8);
        ctx.lineTo(x + 8, y + g.cellH - 8);
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 196, 204, 0.9)";
        ctx.font = '700 9px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("HAZARD", x + g.cellW * 0.5, y + g.cellH * 0.5);
        ctx.restore();
      }
    }

    renderSelectedCell(ctx) {
      if (!this.selectedCell || !this.state.is(GAME_STATES.PLAYING)) return;
      const g = this.getGridMetrics();
      const x = g.left + this.selectedCell.col * g.cellW;
      const y = g.top + this.selectedCell.row * g.cellH;
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 5);

      ctx.save();
      ctx.fillStyle = `rgba(255, 209, 102, ${0.14 + pulse * 0.1})`;
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3;
      ctx.shadowColor = "rgba(255, 209, 102, 0.65)";
      ctx.shadowBlur = 12;
      ctx.fillRect(x + 3, y + 3, g.cellW - 6, g.cellH - 6);
      ctx.strokeRect(x + 3, y + 3, g.cellW - 6, g.cellH - 6);

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffd166";
      ctx.font = '700 11px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      ctx.fillText(`? ${this.selectedCell.label}`, x + g.cellW - 7, y + g.cellH - 6);
      ctx.restore();
    }

    renderCoolantSpills(ctx) {
      for (const sp of this.spills) {
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(sp.angle);
        const pulse = 0.85 + 0.15 * Math.sin(this.elapsed * 1.6 + sp.x * 0.02);
        const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, sp.rx);
        grad.addColorStop(0, `rgba(46, 230, 166, ${0.18 * pulse})`);
        grad.addColorStop(0.65, `rgba(12, 92, 78, ${0.12 * pulse})`);
        grad.addColorStop(1, "rgba(10, 45, 39, 0)");
        ctx.fillStyle = grad;
        ctx.scale(1, sp.ry / sp.rx);
        ctx.beginPath();
        ctx.arc(0, 0, sp.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    renderRadarSweep(ctx) {
      const cx = WORLD_WIDTH * 0.5;
      const cy = WORLD_HEIGHT * 0.5;
      const radius = 520;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ARENA_MARGIN, ARENA_MARGIN + 14, WORLD_WIDTH - ARENA_MARGIN * 2, WORLD_HEIGHT - ARENA_MARGIN * 2 - 14);
      ctx.clip();

      // Concentric glowing cyan range rings
      ctx.strokeStyle = "rgba(56, 242, 255, 0.09)";
      ctx.lineWidth = 1.2;
      for (const r of [120, 240, 360]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rotating radar sweep wedge
      ctx.translate(cx, cy);
      ctx.rotate(this.radarAngle);
      const wedge = ctx.createLinearGradient(0, 0, radius, -95);
      wedge.addColorStop(0, "rgba(56, 242, 255, 0.14)");
      wedge.addColorStop(0.55, "rgba(46, 230, 166, 0.05)");
      wedge.addColorStop(1, "rgba(56, 242, 255, 0)");
      ctx.fillStyle = wedge;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, -0.34, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(56, 242, 255, 0.34)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radius, 0);
      ctx.stroke();

      ctx.restore();
    }

    renderMenuPings(ctx) {
      if (!this.state.is(GAME_STATES.MENU) || this.menuPings.length === 0) return;

      // Connect recent coordinate pings with faint telemetry lines
      ctx.save();
      ctx.lineWidth = 1;
      for (let i = 1; i < this.menuPings.length; i += 1) {
        const a = this.menuPings[i - 1];
        const b = this.menuPings[i];
        const alpha = Math.min(a.life / a.maxLife, b.life / b.maxLife) * 0.28;
        ctx.strokeStyle = `rgba(56, 242, 255, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (const ping of this.menuPings) {
        const t = 1 - ping.life / ping.maxLife;
        const alpha = clamp(1 - t, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = ping.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ping.x, ping.y, 6 + t * 28, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = ping.color;
        ctx.beginPath();
        ctx.arc(ping.x, ping.y, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(ping.label, ping.x + 8, ping.y - 6);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    renderTargetVector(ctx) {
      if (!this.player || !this.state.is(GAME_STATES.PLAYING)) return;

      let target = null;
      let color = "rgba(255, 209, 102, 0.45)";

      if (this.gate.open) {
        target = this.gate;
        color = "rgba(56, 242, 255, 0.56)";
      } else {
        let bestDist = Infinity;
        for (const b of this.beacons) {
          if (b.collected) continue;
          const d = Math.hypot(b.x - this.player.x, b.y - this.player.y);
          if (d < bestDist) {
            bestDist = d;
            target = b;
          }
        }
      }

      if (!target) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -this.elapsed * 36;
      ctx.beginPath();
      ctx.moveTo(this.player.x, this.player.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.restore();
    }

    renderGate(ctx) {
      const g = this.gate;
      if (!g) return;
      const pulse = Math.sin(g.pulse) * 0.5 + 0.5;
      const primary = g.open ? "#38f2ff" : "rgba(140, 183, 184, 0.48)";
      const accent = g.open ? "#ffd166" : "rgba(56, 242, 255, 0.25)";

      ctx.save();
      ctx.translate(g.x, g.y);

      if (g.open) {
        const glow = ctx.createRadialGradient(0, 0, g.radius * 0.2, 0, 0, g.radius * 2.15);
        glow.addColorStop(0, "rgba(56, 242, 255, 0.36)");
        glow.addColorStop(0.55, "rgba(255, 209, 102, 0.16)");
        glow.addColorStop(1, "rgba(56, 242, 255, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, g.radius * 2.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer dashed cyan airlock ring
      ctx.save();
      ctx.rotate(this.elapsed * (g.open ? 0.95 : 0.2));
      ctx.strokeStyle = primary;
      ctx.lineWidth = g.open ? 3 : 2;
      ctx.setLineDash(g.open ? [14, 8] : [6, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, g.radius + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Counter-rotating golden lock ring
      ctx.save();
      ctx.rotate(-this.elapsed * (g.open ? 1.4 : 0.3));
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, g.radius * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Inner airlock core
      ctx.fillStyle = g.open ? "rgba(10, 48, 52, 0.52)" : "rgba(7, 24, 32, 0.72)";
      ctx.strokeStyle = primary;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, g.radius * 0.66, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = g.open ? "#ffd166" : "#8cb7b8";
      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(g.open ? "EXIT" : "LOCK", 0, 0);

      ctx.restore();
    }

    renderObstacles(ctx) {
      for (const obs of this.obstacles) {
        ctx.save();
        ctx.translate(obs.x, obs.y);

        // Soft floor shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
        ctx.beginPath();
        ctx.arc(4, 6, obs.radius + 3, 0, Math.PI * 2);
        ctx.fill();

        // Dark research facility pylon body
        const grad = ctx.createRadialGradient(-obs.radius * 0.3, -obs.radius * 0.3, 4, 0, 0, obs.radius);
        grad.addColorStop(0, "#1c4044");
        grad.addColorStop(0.65, "#0d252b");
        grad.addColorStop(1, "#061318");
        ctx.fillStyle = grad;
        ctx.strokeStyle = "rgba(56, 242, 255, 0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Subtle golden hazard chevron arcs
        ctx.strokeStyle = "rgba(255, 209, 102, 0.4)";
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, obs.radius * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Central glowing cyan indicator
        ctx.fillStyle = "rgba(56, 242, 255, 0.75)";
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    renderBeacons(ctx) {
      for (const b of this.beacons) {
        if (b.collected) continue;
        const wave = (b.pulse % (Math.PI * 2)) / (Math.PI * 2);

        ctx.save();
        ctx.translate(b.x, b.y);

        // Expanding golden clue sonar ring
        ctx.strokeStyle = `rgba(255, 209, 102, ${Math.max(0, 0.72 * (1 - wave))})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + wave * 32, 0, Math.PI * 2);
        ctx.stroke();

        // Warm golden halo
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, b.radius * 2.4);
        glow.addColorStop(0, "rgba(255, 224, 128, 0.56)");
        glow.addColorStop(0.45, "rgba(255, 196, 61, 0.2)");
        glow.addColorStop(1, "rgba(255, 209, 102, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 2.4, 0, Math.PI * 2);
        ctx.fill();

        // Orbiting tiny golden dust motes
        for (let i = 0; i < 3; i += 1) {
          const oa = this.elapsed * 2.1 + i * ((Math.PI * 2) / 3) + b.pulse * 0.2;
          const ox = Math.cos(oa) * (b.radius + 7);
          const oy = Math.sin(oa) * (b.radius + 7);
          ctx.fillStyle = "#fff1b8";
          ctx.beginPath();
          ctx.arc(ox, oy, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Rotating outer cyan reticle ring
        ctx.save();
        ctx.rotate(-this.elapsed * 1.1);
        ctx.strokeStyle = "rgba(56, 242, 255, 0.58)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Rotating golden clue core (octagram star)
        ctx.save();
        ctx.rotate(this.elapsed * 1.5);
        ctx.fillStyle = "#ffd166";
        ctx.strokeStyle = "#fff8dc";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (Math.PI * 2 * i) / 8;
          const r = i % 2 === 0 ? 12.5 : 5.6;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Clue tag
        ctx.fillStyle = "rgba(255, 232, 163, 0.96)";
        ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = "center";
        ctx.fillText(b.code, 0, b.radius + 16);

        ctx.restore();
      }
    }

    renderBeams(ctx) {
      for (const beam of this.beams) {
        const dx = Math.cos(beam.currentAngle) * beam.length;
        const dy = Math.sin(beam.currentAngle) * beam.length;

        ctx.save();
        // Sweep direction warning arc (telegraphs rotation)
        const dir = beam.angularSpeed >= 0 ? 1 : -1;
        ctx.strokeStyle = "rgba(255, 209, 102, 0.32)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(beam.cx, beam.cy, beam.length * 0.85, beam.currentAngle, beam.currentAngle + dir * 0.45, dir < 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(beam.cx, beam.cy, beam.length * 0.85, beam.currentAngle + Math.PI, beam.currentAngle + Math.PI + dir * 0.45, dir < 0);
        ctx.stroke();
        ctx.setLineDash([]);

        // Outer glow beam
        ctx.strokeStyle = "rgba(255, 93, 115, 0.28)";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(beam.cx - dx, beam.cy - dy);
        ctx.lineTo(beam.cx + dx, beam.cy + dy);
        ctx.stroke();

        // Core laser
        ctx.strokeStyle = "#ff5d73";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(beam.cx - dx, beam.cy - dy);
        ctx.lineTo(beam.cx + dx, beam.cy + dy);
        ctx.stroke();

        // White hot center
        ctx.strokeStyle = "#ffe5ea";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(beam.cx - dx, beam.cy - dy);
        ctx.lineTo(beam.cx + dx, beam.cy + dy);
        ctx.stroke();

        // Emitter hub
        ctx.fillStyle = "#190c14";
        ctx.strokeStyle = "#ff5d73";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(beam.cx, beam.cy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    renderMines(ctx) {
      for (const m of this.mines) {
        const pulse = Math.sin(m.phase) * 0.5 + 0.5;
        ctx.save();
        ctx.translate(m.x, m.y);

        // Danger aura
        ctx.fillStyle = `rgba(255, 93, 115, ${0.12 + pulse * 0.14})`;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 9 + pulse * 4, 0, Math.PI * 2);
        ctx.fill();

        // Spikes
        ctx.strokeStyle = "#ff5d73";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < 8; i += 1) {
          const a = (Math.PI * 2 * i) / 8 + this.elapsed * 0.5;
          ctx.moveTo(Math.cos(a) * (m.radius - 3), Math.sin(a) * (m.radius - 3));
          ctx.lineTo(Math.cos(a) * (m.radius + 6), Math.sin(a) * (m.radius + 6));
        }
        ctx.stroke();

        // Body
        ctx.fillStyle = "#2b1019";
        ctx.strokeStyle = "#ff5d73";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Blinking core
        ctx.fillStyle = pulse > 0.5 ? "#ffb3be" : "#ff5d73";
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    renderPatrols(ctx) {
      for (const p of this.patrols) {
        // Track guideline (shows predictable patrol route)
        ctx.save();
        ctx.strokeStyle = "rgba(255, 93, 115, 0.28)";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([6, 7]);
        ctx.beginPath();
        ctx.moveTo(p.x1, p.y1);
        ctx.lineTo(p.x2, p.y2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Track endpoint anchor markers
        ctx.fillStyle = "rgba(255, 209, 102, 0.72)";
        ctx.beginPath();
        ctx.arc(p.x1, p.y1, 3.8, 0, Math.PI * 2);
        ctx.arc(p.x2, p.y2, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Drone unit
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(this.elapsed * 2.4);

        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, p.radius * 1.9);
        glow.addColorStop(0, "rgba(255, 93, 115, 0.35)");
        glow.addColorStop(1, "rgba(255, 93, 115, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ff5d73";
        ctx.strokeStyle = "#ffd6dc";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (Math.PI * 2 * i) / 6;
          const r = i % 2 === 0 ? p.radius : p.radius * 0.68;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();
      }
    }

    renderPlayer(ctx) {
      const p = this.player;
      if (!p) return;

      // Active grid cell highlight (glowing cyan coordinate frame)
      if (this.state.is(GAME_STATES.PLAYING)) {
        const g = this.getGridMetrics();
        const cx = g.left + p.col * g.cellW;
        const cy = g.top + p.row * g.cellH;
        ctx.save();
        ctx.fillStyle = "rgba(56, 242, 255, 0.08)";
        ctx.strokeStyle = "rgba(56, 242, 255, 0.58)";
        ctx.lineWidth = 2;
        ctx.fillRect(cx + 2, cy + 2, g.cellW - 4, g.cellH - 4);
        ctx.strokeRect(cx + 2, cy + 2, g.cellW - 4, g.cellH - 4);
        ctx.restore();
      }

      // Invulnerability flicker after damage
      if (p.invulnTimer > 0 && p.dashTimer <= 0 && Math.floor(p.invulnTimer * 14) % 2 === 0) {
        return;
      }

      const bob = p.isMoving ? Math.sin(p.stridePhase) * 1.4 : Math.sin(this.elapsed * 3) * 0.8;

      ctx.save();
      ctx.translate(p.x, p.y + bob);

      // Dash cooldown ring (golden charge indicator)
      if (p.dashCooldown > 0) {
        const readyRatio = 1 - p.dashCooldown / 1.05;
        ctx.strokeStyle = "rgba(255, 209, 102, 0.65)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 10, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * readyRatio);
        ctx.stroke();
      }

      // Soft glowing cyan halo around explorer (shifts gold during dash)
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, p.radius * 2.5);
      glow.addColorStop(0, p.dashTimer > 0 ? "rgba(255, 209, 102, 0.55)" : "rgba(56, 242, 255, 0.44)");
      glow.addColorStop(1, "rgba(56, 242, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(p.angle);

      // Soft directional headlamp beam
      const beam = ctx.createLinearGradient(6, 0, 56, 0);
      beam.addColorStop(0, "rgba(56, 242, 255, 0.28)");
      beam.addColorStop(1, "rgba(56, 242, 255, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(8, -6);
      ctx.lineTo(56, -22);
      ctx.lineTo(56, 22);
      ctx.lineTo(8, 6);
      ctx.closePath();
      ctx.fill();

      // Explorer research pack (rear)
      ctx.fillStyle = "#0e3b3a";
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 1.6;
      ctx.fillRect(-15, -9, 8, 18);
      ctx.strokeRect(-15, -9, 8, 18);

      // Explorer hazard suit shoulders
      ctx.fillStyle = "#102f40";
      ctx.strokeStyle = p.dashTimer > 0 ? "#ffd166" : "#38f2ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-2, 0, 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Explorer helmet dome
      ctx.fillStyle = "#e6fbff";
      ctx.strokeStyle = "#38f2ff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(2, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing cyan visor facing forward
      ctx.fillStyle = p.dashTimer > 0 ? "#ffd166" : "#00e5ff";
      ctx.beginPath();
      ctx.arc(5, 0, 5.2, -0.78, 0.78);
      ctx.fill();

      ctx.restore();

      // Compact live coordinate tag below explorer
      ctx.fillStyle = "rgba(255, 209, 102, 0.92)";
      ctx.font = '700 10px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(this.cellLabel(p.col, p.row), 0, p.radius + 7);

      ctx.restore();
    }

    renderAfterimages(ctx) {
      for (const g of this.afterimages) {
        const alpha = clamp(g.life / g.maxLife, 0, 1) * 0.42;
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.angle);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = "#38f2ff";
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.lineTo(-12, -12);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-12, 12);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    renderFacilityMotes(ctx) {
      for (const m of this.motes) {
        ctx.globalAlpha = m.alpha * (0.6 + 0.4 * Math.sin(m.phase));
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    renderWisps(ctx) {
      for (const w of this.wisps) {
        if (w.trail.length < 2) continue;
        const alpha = clamp(w.life / w.maxLife, 0, 1);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 209, 102, ${alpha * 0.88})`;
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        w.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        const head = w.trail[w.trail.length - 1];
        ctx.fillStyle = "#fff8dc";
        ctx.beginPath();
        ctx.arc(head.x, head.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    renderRings(ctx) {
      for (const r of this.rings) {
        const t = 1 - r.life / r.maxLife;
        const ease = 1 - Math.pow(1 - t, 3);
        const radius = r.startR + (r.endR - r.startR) * ease;
        ctx.save();
        ctx.globalAlpha = clamp((1 - t) * 0.85, 0, 1);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * (1 - t * 0.55);
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    renderParticles(ctx) {
      for (const pt of this.particles) {
        const alpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    renderFloatingTexts(ctx) {
      ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const ft of this.floatingTexts) {
        const alpha = clamp(ft.life / ft.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
    }
  }

  /* ------------------------------------------------------------------------
   * 8. Bootstrap on DOM Ready
   * ------------------------------------------------------------------------ */
  window.addEventListener("DOMContentLoaded", () => {
    window.FinalCoordinatesGrid = CoordinateSystem;
    window.FinalCoordinatesDeduction = CoordinateDeduction;
    window.FinalCoordinatesApp = new FinalCoordinatesGame();
  });
})();
