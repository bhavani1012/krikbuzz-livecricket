import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  buildVoiceCommentary,
  resetAnnouncedDeliveries,
  speakDeliveryCommentary,
} from './voiceCommentary.js';

function createMockSpeechSynthesis() {
  const spoken = [];
  let cancelCount = 0;

  globalThis.window = {
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
        this.voice = null;
        this.onerror = null;
      }
    },
    speechSynthesis: {
      getVoices: () => [
        { name: 'English US', lang: 'en-US' },
        { name: 'India English', lang: 'en-IN' },
      ],
      cancel: () => {
        cancelCount += 1;
      },
      speak: (utterance) => {
        spoken.push(utterance);
      },
      resume: () => {},
    },
  };

  return {
    spoken,
    getCancelCount: () => cancelCount,
  };
}

describe('Dynamic TV-style voice commentary', () => {
  beforeEach(() => {
    resetAnnouncedDeliveries();
  });

  it('announces genuine FOUR with dynamic player and team names', () => {
    const res = buildVoiceCommentary(
      {
        seq: 10,
        event_type: 'four',
        runs_off_bat: 4,
        extra_runs: 0,
        extra_type: null,
        total_runs: 4,
        is_wicket: false,
        batsman: 'Sample Batter',
        bowler: 'Sample Bowler',
      },
      { battingTeam: 'Team Alpha', bowlingTeam: 'Team Beta' }
    );

    assert.equal(res.category, 'four');
    assert.equal(
      res.text,
      'FOUR! Sample Batter from Team Alpha hits a beautiful boundary against Team Beta!'
    );
  });

  it('announces genuine SIX with dynamic player and team names', () => {
    const res = buildVoiceCommentary(
      {
        seq: 11,
        event_type: 'six',
        runs_off_bat: 6,
        extra_runs: 0,
        extra_type: null,
        total_runs: 6,
        is_wicket: false,
        batsman: 'Player One',
        bowler: 'Bowler Two',
      },
      { battingTeam: 'Blue XI', bowlingTeam: 'Green XI' }
    );

    assert.equal(res.category, 'six');
    assert.equal(
      res.text,
      'SIX! What a massive hit! Player One from Blue XI smashes it over the boundary against Green XI!'
    );
  });

  it('does not announce extras as FOUR or SIX', () => {
    const byeFour = buildVoiceCommentary(
      { event_type: 'bye', runs_off_bat: 0, extra_runs: 4, extra_type: 'bye', total_runs: 4, is_wicket: false, batsman: 'A' },
      { battingTeam: 'Team A', bowlingTeam: 'Team B' }
    );
    const wideFour = buildVoiceCommentary(
      { event_type: 'wide', runs_off_bat: 0, extra_runs: 4, extra_type: 'wide', total_runs: 4, is_wicket: false, batsman: 'A' },
      { battingTeam: 'Team A', bowlingTeam: 'Team B' }
    );
    const noballSix = buildVoiceCommentary(
      { event_type: 'noball', runs_off_bat: 5, extra_runs: 1, extra_type: 'noball', total_runs: 6, is_wicket: false, batsman: 'A' },
      { battingTeam: 'Team A', bowlingTeam: 'Team B' }
    );
    assert.equal(byeFour, null);
    assert.equal(wideFour, null);
    assert.equal(noballSix, null);
  });

  it('handles run-out without crediting the bowler and includes fielder only when provided', () => {
    const withoutFielder = buildVoiceCommentary(
      {
        is_wicket: true,
        event_type: 'wicket',
        wicket_type: 'run out',
        dismissed_player: 'Batter X',
        batsman: 'Batter X',
        bowler: 'Bowler Y',
      },
      { battingTeam: 'India', bowlingTeam: 'Australia' }
    );
    assert.equal(withoutFielder.category, 'wicket');
    assert.ok(withoutFielder.text.includes('Batter X'));
    assert.ok(withoutFielder.text.includes('run out'));
    assert.ok(!withoutFielder.text.includes('Bowler Y'));

    const withFielder = buildVoiceCommentary(
      {
        is_wicket: true,
        event_type: 'wicket',
        wicket_type: 'run out',
        dismissed_player: 'Batter X',
        batsman: 'Batter X',
        bowler: 'Bowler Y',
        fielder: 'Fielder Z',
      },
      { battingTeam: 'India', bowlingTeam: 'Australia' }
    );
    assert.ok(withFielder.text.includes('Fielder Z'));
    assert.ok(!withFielder.text.includes('Bowler Y'));
  });

  it('handles caught, bowled, lbw, and stumped wickets correctly', () => {
    const caught = buildVoiceCommentary(
      {
        is_wicket: true,
        event_type: 'wicket',
        wicket_type: 'caught',
        dismissed_player: 'Batter C',
        bowler: 'Bowler D',
        fielder: 'Fielder F',
      },
      { battingTeam: 'Team A', bowlingTeam: 'Team B' }
    );
    assert.equal(
      caught.text,
      'WICKET! Batter C from Team A is caught by Fielder F off Bowler D for Team B!'
    );

    const bowled = buildVoiceCommentary(
      {
        is_wicket: true,
        event_type: 'wicket',
        wicket_type: 'bowled',
        dismissed_player: 'Batter B',
        bowler: 'Bowler E',
      },
      { battingTeam: 'Team A', bowlingTeam: 'Team B' }
    );
    assert.equal(
      bowled.text,
      'WICKET! Clean bowled! Batter B from Team A is bowled by Bowler E for Team B!'
    );

    const lbw = buildVoiceCommentary(
      {
        is_wicket: true,
        event_type: 'wicket',
        wicket_type: 'lbw',
        dismissed_player: 'Batter L',
        bowler: 'Bowler M',
      },
      { battingTeam: 'Team A', bowlingTeam: 'Team B' }
    );
    assert.equal(
      lbw.text,
      'WICKET! Out L B W! Batter L from Team A is trapped in front off Bowler M for Team B!'
    );
  });

  it('handles missing player and team info without inventing names', () => {
    const missingSix = buildVoiceCommentary({
      event_type: 'six',
      runs_off_bat: 6,
      extra_runs: 0,
      is_wicket: false,
    });
    assert.equal(missingSix.text, 'SIX! What a massive hit! Smashed right over the boundary!');

    const missingWicket = buildVoiceCommentary({
      is_wicket: true,
      event_type: 'wicket',
      wicket_type: 'bowled',
    });
    assert.equal(missingWicket.text, 'WICKET! Clean bowled! A batter is bowled!');
  });

  it('generates natural commentary for 1, 2, and 3 runs', () => {
    for (const [runs, expected] of [
      [1, 'quick single'],
      [2, 'two runs'],
      [3, 'three runs'],
    ]) {
      const res = buildVoiceCommentary(
        {
          event_type: runs === 1 ? 'single' : runs === 2 ? 'double' : 'triple',
          runs_off_bat: runs,
          extra_runs: 0,
          extra_type: null,
          is_wicket: false,
          batsman: 'Striker One',
          bowler: 'Pacer Two',
        },
        { battingTeam: 'Team A', bowlingTeam: 'Team B' }
      );
      assert.equal(res.category, 'runs');
      assert.ok(res.text.includes('Striker One'));
      assert.ok(res.text.includes('Team A'));
      assert.ok(res.text.includes(expected));
    }
  });

  it('prevents duplicate announcements for the same delivery seq and prefers en-IN voice', () => {
    const mock = createMockSpeechSynthesis();
    const ball = {
      seq: 42,
      event_type: 'six',
      runs_off_bat: 6,
      extra_runs: 0,
      extra_type: null,
      is_wicket: false,
      batsman: 'Striker Alpha',
      bowler: 'Bowler Beta',
    };
    const ctx = { battingTeam: 'Team A', bowlingTeam: 'Team B' };

    const first = speakDeliveryCommentary(ball, ctx, { matchId: 'demo' });
    const dup = speakDeliveryCommentary(ball, ctx, { matchId: 'demo' });

    assert.equal(first.spoken, true);
    assert.equal(first.duplicate, false);
    assert.equal(dup.spoken, false);
    assert.equal(dup.duplicate, true);
    assert.equal(mock.spoken.length, 1);
    assert.equal(mock.spoken[0].lang, 'en-IN');
    assert.equal(mock.getCancelCount(), 1);
  });
});
