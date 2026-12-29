import { carById, NOIDA_LEVEL_TRACKS, noUpgrades, effectiveStats, performanceFor, TRACKS } from '../../core/data';
import { DT, emptyControls, Race } from './race';
import { Track } from './track';

const seeded = () => {
  let a = 12345;
  return () => (a = (a * 48271) % 2147483647) / 2147483647;
};

function makeRace(trackIndex = 0, rivals = 5): Race {
  const car = carById('marlin');
  return new Race({
    track: new Track(TRACKS[trackIndex]),
    laps: 1,
    skill: 0.97,
    player: { carId: car.id, paint: '#fff', perf: performanceFor(effectiveStats(car, noUpgrades())) },
    rivals: Array.from({ length: rivals }, () => ({ carId: 'kestrel', paint: '#000' })),
    random: seeded(),
  });
}

const run = (race: Race, seconds: number, input = emptyControls()) => {
  for (let i = 0; i < seconds / DT; i++) race.step(input);
};

/** Skips the countdown and isolates the player on a clear stretch of road. */
function solo(speed = 60): Race {
  const race = makeRace(0, 0);
  race.countdown = 0;
  race.player.dist = 40;
  race.player.d = 0;
  race.player.speed = speed;
  return race;
}

describe('Track', () => {
  it.each(TRACKS)('$name is a sensible loop with a shorter inner cut-through', (def) => {
    const track = new Track(def);
    expect(track.length).toBeGreaterThan(2500);
    let tightest = 0;
    for (let s = 0; s < track.length; s += 4) tightest = Math.max(tightest, Math.abs(track.sample(s).k));
    // every bend is wider than the cut-through offset, so ribbons never fold over
    expect(1 / tightest).toBeGreaterThan(60);
    if (!def.rooftops) {
      const mid = (track.shortcut.from + track.shortcut.to) / 2;
      expect(Math.sign(track.sample(mid).k)).toBe(track.shortcut.side);
      expect(track.corridor(mid, track.shortcut.side * track.shortcut.offset).max -
        track.corridor(mid, track.shortcut.side * track.shortcut.offset).min).toBeCloseTo(9);
    }
  });
});

describe('Race', () => {
  it('holds everyone on the grid during the countdown', () => {
    const race = makeRace();
    const before = race.racers.map((r) => r.dist);
    run(race, 2);
    expect(race.racers.map((r) => r.dist)).toEqual(before);
    expect(race.time).toBe(0);
  });

  it.each([0, 1])('lets every racer finish a lap on track %i', (i) => {
    const race = makeRace(i);
    // the "player" is driven by the same autopilot the game uses for touchdrive
    for (let step = 0; step < 200 / DT && !race.racers.every((r) => r.finished); step++) {
      race.step({ ...race.drive(race.player, 0) });
    }
    expect(race.racers.filter((r) => r.finished).length).toBe(race.racers.length);
    expect(race.player.finishTime).toBeGreaterThan(30);
    expect(race.player.finishTime).toBeLessThan(120);
  });

  it('gives standard nitro on one tap and a shockwave on a double tap', () => {
    const race = solo();
    race.player.nitro = 0.6;
    race.step({ ...emptyControls(), throttle: true, nitroPress: true });
    expect(race.player.nitroMode).toBe('boost');
    run(race, 0.15, { ...emptyControls(), throttle: true });
    race.step({ ...emptyControls(), throttle: true, nitroPress: true });
    expect(race.player.nitroMode).toBe('shockwave');
  });

  it('fires a shockwave on a single tap at a full bar', () => {
    const race = solo();
    race.player.nitro = 1;
    race.step({ ...emptyControls(), nitroPress: true });
    expect(race.player.nitroMode).toBe('shockwave');
  });

  it('charges nitro while drifting', () => {
    const race = solo();
    race.player.nitro = 0.1;
    run(race, 0.6, { ...emptyControls(), throttle: true, brake: true, steer: 0.5 });
    expect(race.player.drifting).toBe(true);
    expect(race.player.nitro).toBeGreaterThan(0.18);
  });

  it('knocks down a rival rammed during a shockwave', () => {
    const race = makeRace(0, 1);
    race.countdown = 0;
    const player = race.player;
    const rival = race.racers.find((r) => !r.isPlayer)!;
    Object.assign(player, { dist: 100, d: 0, speed: 80, nitro: 1, nitroMode: 'shockwave' });
    Object.assign(rival, { dist: 103, d: 0, speed: 50, lane: 0, think: 9 });
    race.step({ ...emptyControls(), throttle: true });
    expect(rival.wrecked).toBeGreaterThan(0);
    expect(player.knockdowns).toBe(1);
    run(race, 2.5, { ...emptyControls(), throttle: true });
    expect(rival.wrecked).toBe(0);
  });

  it('launches off a ramp and rewards a completed flat spin', () => {
    const race = solo(70);
    const ramp = race.track.ramps.find((r) => r.kind === 'flat')!;
    race.player.dist = ramp.s - 3;
    race.player.d = ramp.d;
    const cruise = { ...emptyControls(), throttle: true };
    for (let i = 0; i < 60 && !race.player.airborne; i++) race.step(cruise);
    expect(race.player.airborne).toBe(true);
    run(race, 0.2, cruise);
    race.step({ ...cruise, brakePress: true });
    run(race, 2, cruise);
    expect(race.player.airborne).toBe(false);
    expect(race.player.stunts).toBe(1);
  });
});

describe('Noida City Rooftop Physics', () => {
  it.each(['noida-1', 'noida-2', 'noida-3', 'noida-4', 'noida-5'])('validates jump feasibility for slowest car without Nitro on %s', (id) => {
    const track = new Track(NOIDA_LEVEL_TRACKS[id]);
    const kestrel = performanceFor(effectiveStats(carById('kestrel'), noUpgrades()));
    const approach = 55; // conservative approach speed (< kestrel topSpeed 67.32)
    expect(kestrel.topSpeed).toBeGreaterThan(approach);

    for (const gap of track.gaps) {
      const ramp = track.ramps.find((r) => Math.abs(r.s - gap.rampS) < 1)!;
      expect(ramp).toBeDefined();
      const vy = Math.min(20, Math.max(5.5, approach * (ramp.height / ramp.len) * 1.15));
      const disc = vy * vy + 2 * 24 * (gap.fromElevation - gap.toElevation);
      expect(disc).toBeGreaterThan(0);
      const flight = (vy + Math.sqrt(disc)) / 24;
      const reach = approach * flight;
      expect(gap.to - gap.from).toBeLessThan(reach * 0.78);
      // checkpoints must sit on terraces, never inside gaps
      for (const cp of track.checkpoints) {
        expect(track.gapAt(cp)).toBeNull();
      }
    }
  });

  it.each(['noida-1', 'noida-2', 'noida-3', 'noida-4', 'noida-5'])('completes a full %s race with AI opponents, ramps, and surface-crossing landings', (id) => {
    const kestrel = carById('kestrel');
    const race = new Race({
      track: new Track(NOIDA_LEVEL_TRACKS[id]),
      laps: 1,
      skill: 0.94,
      player: { carId: kestrel.id, paint: '#fff', perf: performanceFor(effectiveStats(kestrel, noUpgrades())) },
      rivals: Array.from({ length: 5 }, () => ({ carId: 'kestrel', paint: '#000' })),
      random: seeded(),
    });
    for (let step = 0; step < 220 / DT && !race.racers.every((r) => r.finished); step++) {
      race.step({ ...race.drive(race.player, 0) });
    }
    expect(race.racers.filter((r) => r.finished).length).toBe(race.racers.length);
    expect(race.player.penaltyTime).toBe(0);
  });

  it('detects undershoot/missed jump, respawns safely on next terrace with +3s penalty, and applies penalty to standings', () => {
    const kestrel = carById('kestrel');
    const race = new Race({
      track: new Track(NOIDA_LEVEL_TRACKS['noida-1']),
      laps: 1,
      skill: 0.94,
      player: { carId: kestrel.id, paint: '#fff', perf: performanceFor(effectiveStats(kestrel, noUpgrades())) },
      rivals: [{ carId: 'kestrel', paint: '#000' }],
      random: seeded(),
    });
    race.countdown = 0;
    const gap = race.track.gaps[0];
    const p = race.player;
    // Enter gap too slowly without hitting the ramp (drive straight off edge at 12 m/s)
    p.dist = gap.from - 1;
    p.d = 0;
    p.speed = 12;
    const prevCheck = p.nextCheckpoint;
    run(race, 2.0, { ...emptyControls(), throttle: false });
    expect(p.penaltyTime).toBe(3);
    expect(p.dist).toBeGreaterThanOrEqual(gap.respawnS);
    expect(p.grace).toBeGreaterThan(0);
    expect(p.airborne).toBe(false);
    expect(p.nextCheckpoint).toBe(prevCheck); // did not skip checkpoints

    // Verify penalty affects final standings
    const rival = race.racers.find((r) => !r.isPlayer)!;
    p.finished = true;
    p.rawFinishTime = 50;
    p.finishTime = 50 + p.penaltyTime; // 53
    rival.finished = true;
    rival.rawFinishTime = 51.5;
    rival.finishTime = 51.5;
    expect(race.standings()[0]).toBe(rival);
  });
});
