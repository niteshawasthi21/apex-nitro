/**
 * Deterministic-ish arcade race simulation, stepped at a fixed 60 Hz.
 * No rendering, DOM or audio here: it emits events and the presentation reacts.
 */
import { Performance, RIVAL_NAMES } from '../../core/data';
import { Corridor, Gap, HALF_WIDTH, Ramp, Sample, Track } from './track';

export const DT = 1 / 60;
export const SHOCKWAVE_BONUS = 17;
const GRAVITY = 24;
const CAR_LENGTH = 4.6;
const CAR_WIDTH = 2.1;
const DOUBLE_TAP = 0.4;

export interface Controls {
  steer: number; // -1 left .. 1 right
  throttle: boolean;
  brake: boolean;
  /** Edge-triggered: true only on the step the button went down. */
  nitroPress: boolean;
  brakePress: boolean;
}

export const emptyControls = (): Controls => ({
  steer: 0,
  throttle: false,
  brake: false,
  nitroPress: false,
  brakePress: false,
});

export type NitroMode = 'off' | 'boost' | 'shockwave';

export interface Racer {
  id: number;
  name: string;
  isPlayer: boolean;
  carId: string;
  paint: string;
  perf: Performance;
  /** Total distance driven from the start line (negative on the grid). */
  dist: number;
  d: number;
  /** Height above the road surface. */
  y: number;
  vy: number;
  speed: number;
  /** Heading relative to the road, positive = pointing right. */
  psi: number;
  /** Visual slide angle while drifting. */
  slip: number;
  steer: number;
  nitro: number;
  nitroMode: NitroMode;
  lastNitroPress: number;
  drifting: boolean;
  braking: boolean;
  airborne: boolean;
  airTime: number;
  spin: number; // radians of the flat spin so far
  spinning: boolean;
  roll: number;
  rollRate: number;
  ramp: Ramp | null;
  boostPad: number;
  wrecked: number; // seconds left of knockdown
  grace: number; // collision immunity after respawn
  wallCooldown: number;
  finished: boolean;
  rawFinishTime: number;
  finishTime: number;
  penaltyTime: number;
  activeJump: { gap: Gap; absY: number; prevAbsY: number; handled: boolean } | null;
  score: number;
  knockdowns: number;
  stunts: number;
  taken: Set<number>;
  padCooldown: number;
  nextCheckpoint: number;
  // AI brain
  skill: number;
  lane: number;
  think: number;
}

export type RaceEventType =
  | 'go'
  | 'count'
  | 'nitro'
  | 'shockwave'
  | 'knockdown'
  | 'wreck'
  | 'bump'
  | 'wall'
  | 'launch'
  | 'land'
  | 'stunt'
  | 'bottle'
  | 'pad'
  | 'drift'
  | 'lap'
  | 'checkpoint'
  | 'penalty'
  | 'finish';

export interface SimEvent {
  type: RaceEventType;
  racer: number;
  value?: number;
  text?: string;
}

export interface RaceConfig {
  track: Track;
  laps: number;
  skill: number;
  player: { carId: string; paint: string; perf: Performance };
  rivals: { carId: string; paint: string }[];
  /** Injected for reproducible tests. */
  random?: () => number;
}

export class Race {
  readonly track: Track;
  readonly laps: number;
  readonly racers: Racer[] = [];
  readonly events: SimEvent[] = [];
  countdown = 3.999;
  time = 0;
  private readonly random: () => number;
  private readonly tmp: Sample = { x: 0, y: 0, z: 0, tx: 0, tz: 1, k: 0, bank: 0, slope: 0 };
  private readonly band: Corridor = { min: 0, max: 0 };
  private readonly aiControls = emptyControls();

  constructor(config: RaceConfig) {
    this.track = config.track;
    this.laps = config.laps;
    this.random = config.random ?? Math.random;
    const total = config.rivals.length + 1;
    // the player starts towards the back of the grid
    const playerSlot = Math.max(0, total - 2);
    let rival = 0;
    for (let slot = 0; slot < total; slot++) {
      const isPlayer = slot === playerSlot;
      const car = isPlayer ? config.player : config.rivals[rival];
      const skill = isPlayer ? 1 : config.skill * (1.025 - rival * 0.011);
      this.racers.push({
        id: slot,
        name: isPlayer ? 'You' : RIVAL_NAMES[rival],
        isPlayer,
        carId: car.carId,
        paint: car.paint,
        perf: config.player.perf, // rivals are tuned relative to the player's car
        dist: -8 - Math.floor(slot / 2) * 9 - (slot % 2) * 3,
        d: slot % 2 ? 3.5 : -3.5,
        y: 0,
        vy: 0,
        speed: 0,
        psi: 0,
        slip: 0,
        steer: 0,
        nitro: 0.34,
        nitroMode: 'off',
        lastNitroPress: -9,
        drifting: false,
        braking: false,
        airborne: false,
        airTime: 0,
        spin: 0,
        spinning: false,
        roll: 0,
        rollRate: 0,
        ramp: null,
        boostPad: 0,
        wrecked: 0,
        grace: 0,
        wallCooldown: 0,
        finished: false,
        rawFinishTime: 0,
        finishTime: 0,
        penaltyTime: 0,
        activeJump: null,
        score: 0,
        knockdowns: 0,
        stunts: 0,
        taken: new Set(),
        padCooldown: 0,
        nextCheckpoint: 0,
        skill,
        lane: slot % 2 ? 3.5 : -3.5,
        think: this.random(),
      });
      if (!isPlayer) rival++;
    }
  }

  get player(): Racer {
    return this.racers.find((r) => r.isPlayer)!;
  }

  get totalDistance(): number {
    return this.track.length * this.laps;
  }

  /** Finished racers by time, the rest by distance. */
  standings(): Racer[] {
    return [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.dist - a.dist;
    });
  }

  private emit(type: RaceEventType, r: Racer, value?: number, text?: string): void {
    this.events.push({ type, racer: r.id, value, text });
  }

  step(playerInput: Controls): void {
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown - 1);
      this.countdown -= DT;
      const after = Math.ceil(this.countdown - 1);
      if (after !== before && after > 0) this.emit('count', this.player, after);
      if (this.countdown <= 1 && this.countdown + DT > 1) this.emit('go', this.player);
      if (this.countdown > 1) return;
      this.countdown = 0;
    }
    this.time += DT;
    for (const r of this.racers) {
      const input = r.isPlayer && !r.finished ? playerInput : this.drive(r, r.lane);
      this.stepRacer(r, input);
    }
    this.collide();
  }

  /** AI driver; also used for touchdrive and the post-finish cool-down. */
  drive(r: Racer, targetD: number): Controls {
    const c = this.aiControls;
    if (!r.isPlayer) {
      r.think -= DT;
      if (r.think <= 0) {
        r.think = 0.7 + this.random() * 1.6;
        r.lane = (this.random() - 0.5) * 13;
        // swerve around whoever is just ahead
        const ahead = this.racers.find(
          (o) => o !== r && o.dist > r.dist && o.dist - r.dist < 18 && Math.abs(o.d - r.d) < 2.5,
        );
        if (ahead) r.lane = ahead.d > 0 ? ahead.d - 4.5 : ahead.d + 4.5;
      }
      targetD = r.lane;
      if (this.track.gaps.length > 0) {
        const s = this.track.wrap(r.dist);
        const upcoming = this.track.gaps.find((g) => {
          const d = g.rampS - s;
          return d >= -5 && d < 65;
        });
        if (upcoming) targetD = 0;
      }
    }
    const want = Math.atan2(targetD - r.d, 26);
    c.steer = Math.max(-1, Math.min(1, (want - r.psi) * 5 + this.track.sample(r.dist + 12, this.tmp).k * r.speed * 0.25));
    c.throttle = true;
    c.brake = false;
    c.brakePress = !r.isPlayer && r.airborne && !r.spinning && r.airTime > 0.15 && r.y > 2 && this.random() < 0.03;
    c.nitroPress = !r.isPlayer && !r.finished && r.nitroMode === 'off' && r.nitro > 0.45 && this.random() < 0.012;
    return c;
  }

  private stepRacer(r: Racer, input: Controls): void {
    const track = this.track;
    r.boostPad = Math.max(0, r.boostPad - DT);
    r.grace = Math.max(0, r.grace - DT);
    r.wallCooldown = Math.max(0, r.wallCooldown - DT);
    r.padCooldown = Math.max(0, r.padCooldown - DT);

    if (r.wrecked > 0) {
      r.wrecked -= DT;
      r.speed *= 1 - 1.3 * DT;
      r.dist += r.speed * DT;
      r.nitroMode = 'off';
      r.drifting = false;
      if (r.wrecked <= 0) {
        r.wrecked = 0;
        r.grace = 1.5;
        r.psi = 0;
        r.y = 0;
        r.airborne = false;
        r.spin = r.roll = 0;
        r.spinning = false;
        r.ramp = null;
        r.d = Math.max(-6, Math.min(6, r.d));
        r.speed = Math.max(r.speed, r.perf.topSpeed * 0.45);
      }
      return;
    }

    // ---- nitro
    if (input.nitroPress && !r.finished) this.pressNitro(r);
    if (r.nitroMode !== 'off') {
      r.nitro -= r.perf.nitroDrain * (r.nitroMode === 'shockwave' ? 1.25 : 0.7) * DT;
      if (r.nitro <= 0 || (input.brake && Math.abs(input.steer) < 0.1 && !r.airborne)) {
        r.nitro = Math.max(0, r.nitro);
        r.nitroMode = 'off';
      }
    }

    // ---- longitudinal
    let top = r.perf.topSpeed;
    if (!r.isPlayer) {
      const gap = this.player.dist - r.dist;
      top *= r.skill * (1 + Math.max(-0.07, Math.min(0.13, gap / 900)));
    }
    let accel = r.perf.accel;
    if (r.nitroMode === 'boost') {
      top += r.perf.nitroBonus;
      accel += 16;
    } else if (r.nitroMode === 'shockwave') {
      top += r.perf.nitroBonus + SHOCKWAVE_BONUS;
      accel += 40;
    }
    if (r.boostPad > 0) {
      top += 15;
      accel += 30;
    }
    r.braking = input.brake && !r.airborne;
    r.drifting = r.braking && Math.abs(input.steer) > 0.2 && r.speed > 20;
    if (!r.airborne) {
      if (r.drifting) {
        r.speed += (top * 0.88 - r.speed) * DT * 0.6;
      } else if (input.brake) {
        r.speed = Math.max(0, r.speed - r.perf.brakeDecel * DT);
      } else if (input.throttle && r.speed < top) {
        // strong off the line, tapering towards the limit
        r.speed = Math.min(top, r.speed + accel * (1 - 0.6 * (r.speed / top)) * 1.5 * DT);
      } else {
        const rest = input.throttle ? top : 0;
        r.speed += Math.sign(rest - r.speed) * Math.min(Math.abs(rest - r.speed), (input.throttle ? 14 : 9) * DT);
      }
    }

    // ---- steering, in track space
    r.steer += (input.steer - r.steer) * Math.min(1, DT * 11);
    const road = track.sample(r.dist, this.tmp);
    if (!r.airborne) {
      const grip = Math.min(1, r.speed / 14);
      const agility = r.perf.turn * (1 - 0.35 * Math.min(1, r.speed / 120)) * (r.drifting ? 1.45 : 1);
      r.psi += r.steer * agility * grip * DT * (r.speed > 0.5 ? 1 : 0);
      // arcade assist: the road only pushes you gently wide, and you self-centre
      r.psi -= road.k * r.speed * (r.drifting ? 0.04 : 0.16) * DT;
      if (Math.abs(input.steer) < 0.1) r.psi -= r.psi * Math.min(1, DT * 5);
      const limit = r.drifting ? 0.4 : 0.3;
      r.psi = Math.max(-limit, Math.min(limit, r.psi));
    } else if (this.track.gaps.length > 0) {
      r.psi = Math.max(-0.3, Math.min(0.3, r.psi + r.steer * r.perf.turn * 0.22 * DT));
    }
    const slipTarget = r.drifting ? Math.sign(r.steer) * 0.42 : 0;
    r.slip += (slipTarget - r.slip) * Math.min(1, DT * 6);
    if (r.drifting) {
      const before = r.nitro;
      r.nitro = Math.min(1, r.nitro + 0.17 * DT);
      r.score += 120 * DT;
      if (Math.floor(before * 4) !== Math.floor(r.nitro * 4)) this.emit('drift', r);
    }

    // inside of a bend covers more track per metre driven
    const stretch = 1 / Math.max(0.75, 1 - r.d * road.k);
    const prevDist = r.dist;
    r.dist += r.speed * Math.cos(r.psi) * stretch * DT;
    r.d += r.speed * Math.sin(r.psi) * DT;

    this.walls(r);
    this.vertical(r, input, prevDist);
    this.pickups(r);
    this.progress(r, prevDist);
  }

  private pressNitro(r: Racer): void {
    const double = this.time - r.lastNitroPress < DOUBLE_TAP;
    r.lastNitroPress = this.time;
    if (r.nitroMode === 'shockwave') return;
    if (r.nitro >= 0.995 || (double && r.nitro >= 0.2)) {
      r.nitroMode = 'shockwave';
      this.emit('shockwave', r);
    } else if (r.nitroMode === 'off' && r.nitro > 0.02) {
      r.nitroMode = 'boost';
      this.emit('nitro', r);
    }
  }

  private walls(r: Racer): void {
    const band = this.track.corridor(r.dist, r.d, this.band);
    const min = band.min + CAR_WIDTH / 2;
    const max = band.max - CAR_WIDTH / 2;
    if (r.d >= min && r.d <= max) return;
    const over = r.d < min ? min - r.d : r.d - max;
    const side = r.d < min ? -1 : 1;
    r.d = side < 0 ? min : max;
    const impact = Math.max(0, r.psi * side) * r.speed + over * 3;
    r.psi = -side * Math.min(0.06, Math.abs(r.psi) * 0.4);
    if (impact > 7 && r.wallCooldown === 0) {
      r.wallCooldown = 0.6;
      const shield = 1 - r.perf.impactShield;
      if (r.nitroMode !== 'shockwave') r.speed *= Math.max(0.7, 1 - impact * 0.008 * shield);
      this.emit('wall', r, side);
    } else {
      r.speed *= 1 - 0.15 * DT;
    }
  }

  private vertical(r: Racer, input: Controls, prevDist: number): void {
    const track = this.track;
    const s = track.wrap(r.dist);
    if (!r.airborne) {
      let on: Ramp | null = null;
      for (const ramp of track.ramps) {
        const along = s - ramp.s;
        if (along < 0 || along > ramp.len || Math.abs(r.d - ramp.d) > ramp.half) continue;
        // only mount from the low end
        if (r.ramp === ramp || along < 6) on = ramp;
      }
      if (on) {
        r.ramp = on;
        r.y = (on.height * (s - on.s)) / on.len;
      } else if (r.ramp) {
        const ramp = r.ramp;
        r.ramp = null;
        const offEnd = s - ramp.s > ramp.len - 0.5;
        r.airborne = true;
        r.airTime = 0;
        r.vy = offEnd ? Math.min(20, Math.max(5.5, r.speed * (ramp.height / ramp.len) * 1.15)) : 0;
        const gap = offEnd ? (track.gaps.find((g) => Math.abs(g.rampS - ramp.s) < 5) ?? track.gapAt(s)) : track.gapAt(s);
        if (gap) {
          const absY = gap.fromElevation + r.y;
          r.activeJump = { gap, absY, prevAbsY: absY, handled: false };
        }
        if (offEnd && r.speed > 25) {
          r.spin = 0;
          r.spinning = false;
          r.roll = 0;
          const flight = (r.vy + Math.sqrt(r.vy * r.vy + 2 * GRAVITY * Math.max(0, r.y))) / GRAVITY;
          r.rollRate = ramp.kind === 'barrel' ? (Math.PI * 2) / (flight * 0.9) : 0;
          this.emit('launch', r);
        }
      } else {
        const gap = track.gapAt(s);
        if (gap) {
          r.airborne = true;
          r.airTime = 0;
          r.vy = 0;
          r.activeJump = { gap, absY: gap.fromElevation, prevAbsY: gap.fromElevation, handled: false };
          this.emit('launch', r);
        } else {
          r.y = 0;
        }
      }
      return;
    }

    r.airTime += DT;
    r.vy -= GRAVITY * DT;
    if (input.brakePress && !r.spinning && r.spin === 0 && r.rollRate === 0 && r.y > 1) r.spinning = true;
    if (r.spinning) {
      r.spin = Math.min(Math.PI * 2, r.spin + ((Math.PI * 2) / 0.7) * DT);
      if (r.spin >= Math.PI * 2) r.spinning = false;
    }
    if (r.rollRate) r.roll = Math.min(Math.PI * 2, r.roll + r.rollRate * DT);

    if (r.activeJump) {
      const j = r.activeJump;
      j.prevAbsY = j.absY;
      j.absY += r.vy * DT;
      const destElev = track.surfaceElevation(s);
      const refY =
        destElev ??
        j.gap.fromElevation +
          (j.gap.toElevation - j.gap.fromElevation) *
            Math.min(1, Math.max(0, (s - j.gap.from) / Math.max(1, j.gap.to - j.gap.from)));
      r.y = j.absY - refY;

      const onDeck = destElev !== null && Math.abs(r.d) <= HALF_WIDTH + 0.5;
      const crossedDown = onDeck && r.vy <= 0 && j.prevAbsY >= destElev - 0.35 && j.absY <= destElev + 0.1;
      if (crossedDown) {
        r.activeJump = null;
        r.y = 0;
      } else {
        const undershot = j.absY < j.gap.toElevation - 4.0;
        const passedLanding = s >= j.gap.landS || (j.gap.landS > track.length * 0.8 && s < track.length * 0.2);
        const missedLanding = destElev !== null && passedLanding && j.absY < destElev - 0.35;
        const offCorridor = destElev === null && Math.abs(r.d) > HALF_WIDTH + 1.5;
        if (undershot || missedLanding || offCorridor) {
          this.failJump(r, prevDist);
        }
        return;
      }
    } else {
      r.y += r.vy * DT;
      if (r.y > 0) return;
    }

    // ---- touchdown
    r.y = 0;
    r.vy = 0;
    r.airborne = false;
    const progress = r.spin / (Math.PI * 2);
    const botched = progress > 0.06 && progress < 0.82;
    if (botched) {
      r.speed *= 0.6 + r.perf.landingStability * 0.6;
      this.emit('land', r, 0, 'ROUGH LANDING');
    } else {
      const stunts: string[] = [];
      if (progress >= 0.82) stunts.push('360° SPIN');
      if (r.roll >= Math.PI * 1.8) stunts.push('BARREL ROLL');
      this.emit('land', r, 1);
      if (stunts.length) {
        r.stunts += stunts.length;
        r.score += 500 * stunts.length;
        r.nitro = Math.min(1, r.nitro + 0.3 * stunts.length);
        this.emit('stunt', r, 500 * stunts.length, stunts.join(' + '));
      } else if (r.airTime > 0.6) {
        r.score += Math.round(r.airTime * 100);
        r.nitro = Math.min(1, r.nitro + 0.1);
        this.emit('stunt', r, Math.round(r.airTime * 100), `AIR TIME ${r.airTime.toFixed(1)}s`);
      }
    }
    r.spin = 0;
    r.roll = 0;
    r.rollRate = 0;
    r.spinning = false;
  }

  private failJump(r: Racer, prevDist: number): void {
    const j = r.activeJump;
    if (!j || j.handled) return;
    j.handled = true;
    r.activeJump = null;
    const lapBase = Math.floor(Math.max(0, r.dist) / this.track.length) * this.track.length;
    r.dist = Math.max(r.dist, lapBase + j.gap.respawnS);
    r.d = 0;
    r.y = 0;
    r.vy = 0;
    r.psi = 0;
    r.slip = 0;
    r.airborne = false;
    r.airTime = 0;
    r.spin = 0;
    r.spinning = false;
    r.roll = 0;
    r.rollRate = 0;
    r.ramp = null;
    r.speed = r.perf.topSpeed * 0.65;
    r.grace = 1.8;
    r.penaltyTime += 3.0;
    if (!r.isPlayer) r.lane = 0;
    this.progress(r, prevDist);
    this.emit('penalty', r, 3, 'MISSED JUMP +3.0s');
  }

  private pickups(r: Racer): void {
    const track = this.track;
    const s = track.wrap(r.dist);
    if (r.y > 3) return;
    if (r.padCooldown === 0) {
      for (const pad of track.pads) {
        if (Math.abs(s - pad.s) < 4 && Math.abs(r.d - pad.d) < 2.6) {
          r.boostPad = 1.4;
          r.padCooldown = 1;
          r.speed += 8;
          this.emit('pad', r);
        }
      }
    }
    const lap = Math.max(0, Math.floor(r.dist / track.length));
    for (let i = 0; i < track.bottles.length; i++) {
      const b = track.bottles[i];
      if (Math.abs(s - b.s) > 3 || Math.abs(r.d - b.d) > 1.9) continue;
      const key = lap * 1000 + i; // bottles come back every lap, for each racer
      if (r.taken.has(key)) continue;
      r.taken.add(key);
      r.nitro = Math.min(1, r.nitro + (b.kind === 'yellow' ? 0.22 : 0.12));
      r.score += 50;
      this.emit('bottle', r, i, b.kind);
    }
  }

  private progress(r: Racer, prev: number): void {
    if (r.finished) return;
    const L = this.track.length;
    if (r.dist >= this.totalDistance) {
      r.finished = true;
      // interpolate inside the step for a fair photo finish, then add accumulated penalties
      r.rawFinishTime = this.time - DT * ((r.dist - this.totalDistance) / Math.max(0.001, r.dist - prev));
      r.finishTime = r.rawFinishTime + r.penaltyTime;
      r.nitroMode = 'off';
      this.emit('finish', r);
      return;
    }
    const gates = this.track.checkpoints;
    const lap = Math.floor(r.nextCheckpoint / (gates.length + 1));
    const index = r.nextCheckpoint % (gates.length + 1);
    const mark = index < gates.length ? lap * L + gates[index] : (lap + 1) * L;
    if (r.dist >= mark) {
      r.nextCheckpoint++;
      if (index < gates.length) this.emit('checkpoint', r, this.time);
      else this.emit('lap', r, lap + 2);
    }
  }

  private collide(): void {
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (a.wrecked || b.wrecked || a.grace || b.grace) continue;
        const ds = b.dist - a.dist;
        // lapped cars still collide, so compare positions on the loop
        const L = this.track.length;
        const gap = ((((ds + L / 2) % L) + L) % L) - L / 2;
        const dd = b.d - a.d;
        if (Math.abs(gap) > CAR_LENGTH || Math.abs(dd) > CAR_WIDTH || Math.abs(a.y - b.y) > 1.4) continue;
        const aHot = a.nitroMode === 'shockwave' || a.spinning;
        const bHot = b.nitroMode === 'shockwave' || b.spinning;
        if (aHot !== bHot) {
          this.knockdown(aHot ? a : b, aHot ? b : a);
          continue;
        }
        // shove apart; the car behind gives up a little speed to the one in front
        const push = (CAR_WIDTH - Math.abs(dd)) / 2;
        const dir = dd >= 0 ? 1 : -1;
        a.d -= dir * push;
        b.d += dir * push;
        const rear = gap > 0 ? a : b;
        const front = gap > 0 ? b : a;
        if (Math.abs(dd) < 1.6 && rear.speed > front.speed) {
          const exchange = (rear.speed - front.speed) * 0.5;
          rear.speed -= exchange * (1 - rear.perf.impactShield * 0.6);
          front.speed += exchange * 0.6;
        }
        if (a.wallCooldown === 0 && b.wallCooldown === 0) {
          a.wallCooldown = b.wallCooldown = 0.5;
          this.emit('bump', a.isPlayer ? a : b);
        }
      }
    }
    for (const r of this.racers) r.d = Math.max(-40, Math.min(40, r.d));
  }

  knockdown(attacker: Racer, victim: Racer): void {
    victim.wrecked = 2.2;
    victim.speed *= 0.55;
    attacker.knockdowns++;
    attacker.score += 750;
    attacker.nitro = Math.min(1, attacker.nitro + 0.28);
    this.emit('knockdown', attacker, victim.id, victim.name);
    this.emit('wreck', victim);
  }
}

export const LANES = [-6, -2, 2, 6];
export { HALF_WIDTH };
