import { carById, noUpgrades, effectiveStats, performanceFor, TRACKS } from '../../core/data';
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
    const mid = (track.shortcut.from + track.shortcut.to) / 2;
    expect(Math.sign(track.sample(mid).k)).toBe(track.shortcut.side);
    expect(track.corridor(mid, track.shortcut.side * track.shortcut.offset).max -
      track.corridor(mid, track.shortcut.side * track.shortcut.offset).min).toBeCloseTo(9);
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
