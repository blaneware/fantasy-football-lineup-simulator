import { emptyStats } from '../lib/scoring'
import type { Player, Position, StatLine, Volatility } from '../lib/types'
import { EXTRA_PLAYERS } from './playersExtra'

const SIGMA: Record<Volatility, number> = {
  steady: 0.24,
  balanced: 0.32,
  volatile: 0.42,
}

function slug(name: string, team: string): string {
  return `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${team.toLowerCase()}`
}

function stats(partial: Partial<StatLine>): StatLine {
  return { ...emptyStats(), ...partial }
}

function make(
  name: string,
  team: string,
  pos: Position,
  line: Partial<StatLine>,
  volatility: Volatility,
): Player {
  return {
    id: slug(name, team),
    name,
    team,
    pos,
    stats: stats(line),
    volatility,
    sigma: SIGMA[volatility],
  }
}

function qb(
  name: string,
  team: string,
  passYds: number,
  passTD: number,
  passINT: number,
  rushYds: number,
  rushTD: number,
  volatility: Volatility = 'balanced',
): Player {
  return make(name, team, 'QB', { passYds, passTD, passINT, rushYds, rushTD, fum: 0.18 }, volatility)
}

function rb(
  name: string,
  team: string,
  rushYds: number,
  rushTD: number,
  rec: number,
  recYds: number,
  recTD: number,
  volatility: Volatility = 'balanced',
): Player {
  return make(name, team, 'RB', { rushYds, rushTD, rec, recYds, recTD, fum: 0.08 }, volatility)
}

function wr(
  name: string,
  team: string,
  rec: number,
  recYds: number,
  recTD: number,
  rushYds = 0,
  volatility: Volatility = 'balanced',
): Player {
  return make(name, team, 'WR', { rec, recYds, recTD, rushYds, fum: 0.04 }, volatility)
}

function te(
  name: string,
  team: string,
  rec: number,
  recYds: number,
  recTD: number,
  volatility: Volatility = 'balanced',
): Player {
  return make(name, team, 'TE', { rec, recYds, recTD, fum: 0.03 }, volatility)
}

function k(
  name: string,
  team: string,
  fgShort: number,
  fgMid: number,
  fgLong: number,
  xp: number,
  volatility: Volatility = 'volatile',
): Player {
  return make(name, team, 'K', { fgShort, fgMid, fgLong, xp, fgMiss: 0.22 }, volatility)
}

function dst(
  team: string,
  name: string,
  sacks: number,
  dstInt: number,
  dstFR: number,
  dstTD: number,
  ptsAllowed: number,
): Player {
  return make(`${name} D/ST`, team, 'DST', { sacks, dstInt, dstFR, dstTD, ptsAllowed }, 'volatile')
}

export const PLAYERS: Player[] = [
  qb('Josh Allen', 'BUF', 248, 1.72, 0.62, 38, 0.48, 'balanced'),
  qb('Lamar Jackson', 'BAL', 232, 1.68, 0.58, 46, 0.32, 'volatile'),
  qb('Drake Maye', 'NE', 262, 1.82, 0.7, 28, 0.22, 'balanced'),
  qb('Joe Burrow', 'CIN', 278, 2.05, 0.62, 12, 0.08, 'steady'),
  qb('Tanner McKee', 'PHI', 183, 0.61, 0.56, 11, 0.08, 'steady'),
  qb('Jayden Daniels', 'WAS', 236, 1.48, 0.6, 42, 0.28, 'volatile'),
  qb('Caleb Williams', 'CHI', 252, 1.7, 0.72, 24, 0.18, 'balanced'),
  qb('Justin Herbert', 'LAC', 258, 1.62, 0.58, 18, 0.12, 'steady'),
  qb('Trevor Lawrence', 'JAX', 254, 1.66, 0.68, 16, 0.14, 'balanced'),
  qb('Dak Prescott', 'DAL', 268, 1.78, 0.64, 10, 0.1, 'steady'),
  qb('Brock Purdy', 'SF', 246, 1.74, 0.55, 14, 0.1, 'steady'),
  qb('Bo Nix', 'DEN', 244, 1.52, 0.66, 22, 0.16, 'balanced'),
  qb('Jaxson Dart', 'NYG', 238, 1.5, 0.78, 30, 0.2, 'volatile'),
  qb('Patrick Mahomes', 'KC', 250, 1.58, 0.52, 16, 0.1, 'steady'),
  qb('Jared Goff', 'DET', 272, 1.88, 0.6, 6, 0.04, 'steady'),
  qb('Matthew Stafford', 'LAR', 270, 1.84, 0.62, 4, 0.02, 'steady'),
  qb('Kyler Murray', 'MIN', 228, 1.42, 0.64, 32, 0.22, 'volatile'),
  qb('Jordan Love', 'GB', 242, 1.5, 0.7, 12, 0.08, 'balanced'),
  qb('Baker Mayfield', 'TB', 256, 1.7, 0.68, 14, 0.12, 'balanced'),
  qb('Tyler Shough', 'NO', 240, 1.46, 0.74, 14, 0.08, 'volatile'),
  qb('Malik Willis', 'MIA', 198, 1.12, 0.7, 36, 0.24, 'volatile'),
  qb('Kyle McCord', 'MIA', 168, 0.78, 0.62, 9, 0.06, 'balanced'),
  qb('Sam Darnold', 'SEA', 234, 1.48, 0.66, 10, 0.06, 'balanced'),
  qb('C.J. Stroud', 'HOU', 246, 1.44, 0.58, 12, 0.06, 'steady'),
  qb('Daniel Jones', 'ATL', 214, 1.18, 0.72, 18, 0.1, 'balanced'),
  qb('Cam Ward', 'TEN', 226, 1.28, 0.82, 16, 0.1, 'volatile'),
  qb('Bryce Young', 'CAR', 232, 1.36, 0.7, 14, 0.08, 'balanced'),
  qb('Jacoby Brissett', 'BAL', 228, 1.32, 0.68, 8, 0.04, 'steady'),
  qb('Will Howard', 'PIT', 186, 1.02, 0.87, 12, 0.15, 'balanced'),
  qb('Geno Smith', 'NYJ', 236, 1.38, 0.72, 8, 0.04, 'balanced'),
  qb('Fernando Mendoza', 'LV', 222, 1.3, 0.76, 12, 0.08, 'volatile'),
  qb('Shedeur Sanders', 'CLE', 218, 1.22, 0.8, 14, 0.08, 'volatile'),
  qb('Anthony Richardson', 'IND', 196, 1.16, 0.74, 38, 0.28, 'volatile'),
  qb('J.J. McCarthy', 'NYG', 210, 1.2, 0.7, 16, 0.1, 'volatile'),
  qb('Michael Penix Jr.', 'ATL', 220, 1.28, 0.66, 8, 0.04, 'balanced'),

  rb('Jahmyr Gibbs', 'DET', 86, 0.72, 4.6, 38, 0.22, 'balanced'),
  rb('Bijan Robinson', 'ATL', 82, 0.62, 4.2, 34, 0.18, 'balanced'),
  rb('Jonathan Taylor', 'IND', 88, 0.7, 2.6, 20, 0.08, 'balanced'),
  rb('James Cook', 'BUF', 84, 0.58, 2.4, 18, 0.08, 'steady'),
  rb('Christian McCaffrey', 'SF', 62, 0.48, 5.4, 46, 0.24, 'balanced'),
  rb('Saquon Barkley', 'PHI', 80, 0.6, 2.8, 22, 0.1, 'balanced'),
  rb('Tank Bigsby', 'PHI', 70, 0.48, 1.5, 10, 0.04, 'volatile'),
  rb('Will Shipley', 'PHI', 34, 0.2, 2.4, 18, 0.08, 'balanced'),
  rb('Derrick Henry', 'BAL', 92, 0.78, 1.2, 8, 0.04, 'steady'),
  rb('Chase Brown', 'CIN', 72, 0.52, 3.8, 28, 0.14, 'balanced'),
  rb('Kenneth Walker', 'KC', 78, 0.58, 2.6, 20, 0.1, 'balanced'),
  rb('Omarion Hampton', 'LAC', 74, 0.54, 2.8, 22, 0.1, 'balanced'),
  rb("De'Von Achane", 'MIA', 68, 0.46, 4.0, 32, 0.16, 'volatile'),
  rb('Ashton Jeanty', 'LV', 76, 0.56, 3.2, 24, 0.12, 'balanced'),
  rb('Jeremiyah Love', 'ARI', 70, 0.48, 2.8, 22, 0.1, 'balanced'),
  rb('Breece Hall', 'NYJ', 68, 0.42, 3.6, 28, 0.12, 'balanced'),
  rb('Javonte Williams', 'DAL', 74, 0.62, 2.4, 18, 0.08, 'balanced'),
  rb('Kyren Williams', 'LAR', 70, 0.58, 2.2, 16, 0.08, 'steady'),
  rb('Travis Etienne', 'NO', 66, 0.44, 3.4, 26, 0.12, 'balanced'),
  rb('Cam Skattebo', 'NYG', 68, 0.5, 2.6, 18, 0.08, 'balanced'),
  rb("D'Andre Swift", 'CHI', 64, 0.4, 3.0, 22, 0.1, 'balanced'),
  rb('Quinshon Judkins', 'CLE', 66, 0.46, 1.8, 12, 0.06, 'balanced'),
  rb('Bucky Irving', 'TB', 64, 0.42, 3.2, 24, 0.1, 'balanced'),
  rb('David Montgomery', 'HOU', 62, 0.58, 1.8, 12, 0.06, 'steady'),
  rb('Bhayshul Tuten', 'JAX', 58, 0.38, 2.2, 16, 0.08, 'volatile'),
  rb('Rhamondre Stevenson', 'NE', 62, 0.4, 3.0, 22, 0.1, 'balanced'),
  rb('Jaylen Warren', 'PIT', 52, 0.28, 3.4, 26, 0.1, 'balanced'),
  rb('Jadarian Price', 'SEA', 56, 0.36, 2.0, 14, 0.06, 'balanced'),
  rb('TreVeyon Henderson', 'NE', 54, 0.34, 2.4, 18, 0.08, 'volatile'),
  rb('Tony Pollard', 'TEN', 58, 0.32, 2.4, 16, 0.06, 'balanced'),
  rb('Chuba Hubbard', 'CAR', 56, 0.34, 2.2, 16, 0.06, 'steady'),
  rb('Rico Dowdle', 'PIT', 58, 0.36, 2.0, 14, 0.06, 'balanced'),
  rb('J.K. Dobbins', 'JAX', 54, 0.38, 1.4, 10, 0.04, 'volatile'),
  rb('Aaron Jones', 'MIN', 48, 0.28, 2.8, 20, 0.08, 'balanced'),
  rb('Jonathon Brooks', 'CAR', 50, 0.3, 2.0, 14, 0.06, 'volatile'),
  rb('RJ Harvey', 'DEN', 46, 0.28, 2.6, 20, 0.08, 'volatile'),
  rb('Kenny Gainwell', 'TB', 32, 0.18, 3.6, 26, 0.1, 'balanced'),
  rb('Josh Jacobs', 'GB', 62, 0.48, 2.0, 14, 0.06, 'steady'),
  rb('Kyle Monangai', 'CHI', 42, 0.26, 1.4, 10, 0.04, 'balanced'),
  rb('MarShawn Lloyd', 'GB', 44, 0.28, 1.6, 12, 0.04, 'volatile'),
  rb('Jacory Croskey-Merritt', 'WAS', 50, 0.32, 1.4, 10, 0.04, 'balanced'),
  rb('Jordan Mason', 'MIN', 48, 0.34, 1.2, 8, 0.04, 'steady'),
  rb('Alvin Kamara', 'NO', 42, 0.26, 3.8, 28, 0.12, 'balanced'),
  rb('Zach Charbonnet', 'SEA', 46, 0.32, 1.8, 12, 0.06, 'balanced'),
  rb('Rachaad White', 'WAS', 36, 0.18, 3.2, 24, 0.1, 'balanced'),
  rb('Tyjae Spears', 'TEN', 38, 0.2, 2.8, 20, 0.08, 'volatile'),
  rb('Jaylen Wright', 'MIA', 40, 0.22, 1.6, 12, 0.06, 'volatile'),
  rb('Blake Corum', 'LAR', 42, 0.28, 1.2, 8, 0.04, 'steady'),
  rb('Tyler Allgeier', 'ARI', 44, 0.3, 1.2, 8, 0.04, 'steady'),
  rb('Braelon Allen', 'NYJ', 40, 0.26, 1.4, 10, 0.04, 'balanced'),
  rb('Woody Marks', 'HOU', 38, 0.22, 2.2, 16, 0.06, 'balanced'),
  rb('Ollie Gordon', 'MIA', 36, 0.22, 1.4, 10, 0.04, 'volatile'),
  rb('Dylan Sampson', 'CLE', 40, 0.24, 1.8, 12, 0.06, 'volatile'),
  rb('Kaleb Johnson', 'GB', 42, 0.26, 1.2, 8, 0.04, 'balanced'),
  rb('Trey Benson', 'ARI', 38, 0.22, 1.6, 12, 0.04, 'volatile'),
  rb('Isaac Guerendo', 'SF', 34, 0.2, 1.4, 10, 0.04, 'volatile'),
  rb('Keaton Mitchell', 'LAC', 32, 0.16, 1.6, 14, 0.06, 'volatile'),
  rb('Emanuel Wilson', 'SEA', 36, 0.22, 1.0, 6, 0.02, 'steady'),
  rb('Kimani Vidal', 'LAC', 34, 0.18, 1.4, 10, 0.04, 'balanced'),
  rb('Trevor Etienne', 'CAR', 32, 0.18, 1.6, 12, 0.04, 'volatile'),

  wr("Ja'Marr Chase", 'CIN', 7.2, 98, 0.62, 4, 'balanced'),
  wr('Puka Nacua', 'LAR', 7.6, 102, 0.55, 6, 'balanced'),
  wr('Jaxon Smith-Njigba', 'SEA', 7.0, 96, 0.52, 2, 'balanced'),
  wr('Amon-Ra St. Brown', 'DET', 7.8, 92, 0.58, 2, 'steady'),
  wr('CeeDee Lamb', 'DAL', 6.6, 88, 0.5, 3, 'balanced'),
  wr('Justin Jefferson', 'MIN', 6.4, 92, 0.52, 0, 'balanced'),
  wr('Drake London', 'ATL', 6.2, 82, 0.46, 0, 'balanced'),
  wr('A.J. Brown', 'NE', 5.8, 86, 0.54, 0, 'volatile'),
  wr('Rashee Rice', 'KC', 5.6, 72, 0.42, 4, 'balanced'),
  wr('Nico Collins', 'HOU', 5.4, 84, 0.5, 0, 'volatile'),
  wr('Chris Olave', 'NO', 6.2, 82, 0.4, 0, 'balanced'),
  wr('George Pickens', 'DAL', 5.2, 80, 0.48, 0, 'volatile'),
  wr('Zay Flowers', 'BAL', 5.6, 76, 0.4, 6, 'balanced'),
  wr('Garrett Wilson', 'NYJ', 6.0, 78, 0.38, 2, 'balanced'),
  wr('DeVonta Smith', 'PHI', 5.8, 76, 0.42, 0, 'steady'),
  wr('Malik Nabers', 'NYG', 6.0, 80, 0.4, 2, 'volatile'),
  wr('Tetairoa McMillan', 'CAR', 5.6, 78, 0.42, 0, 'balanced'),
  wr('Emeka Egbuka', 'TB', 5.2, 72, 0.4, 2, 'balanced'),
  wr('Tee Higgins', 'CIN', 5.0, 74, 0.5, 0, 'volatile'),
  wr('Ladd McConkey', 'LAC', 5.4, 70, 0.36, 2, 'steady'),
  wr('Davante Adams', 'LAR', 5.0, 68, 0.48, 0, 'balanced'),
  wr('Jaylen Waddle', 'DEN', 5.2, 74, 0.38, 4, 'volatile'),
  wr('Jameson Williams', 'DET', 4.2, 72, 0.42, 6, 'volatile'),
  wr('DJ Moore', 'BUF', 4.8, 64, 0.34, 2, 'balanced'),
  wr('Terry McLaurin', 'WAS', 4.8, 70, 0.4, 0, 'steady'),
  wr('Luther Burden', 'CHI', 5.0, 68, 0.36, 4, 'balanced'),
  wr('Rome Odunze', 'CHI', 4.6, 66, 0.38, 0, 'balanced'),
  wr('Mike Evans', 'SF', 4.4, 68, 0.5, 0, 'volatile'),
  wr('Christian Watson', 'GB', 4.0, 68, 0.42, 2, 'volatile'),
  wr('Parker Washington', 'JAX', 4.8, 64, 0.32, 2, 'balanced'),
  wr('Courtland Sutton', 'DEN', 4.4, 62, 0.38, 0, 'steady'),
  wr('DK Metcalf', 'PIT', 4.4, 66, 0.4, 0, 'volatile'),
  wr('Marvin Harrison Jr.', 'HOU', 4.2, 62, 0.36, 0, 'balanced'),
  wr('Alec Pierce', 'IND', 3.4, 64, 0.36, 0, 'volatile'),
  wr('Michael Pittman', 'PIT', 4.6, 58, 0.28, 0, 'steady'),
  wr('Carnell Tate', 'TEN', 4.4, 62, 0.32, 0, 'balanced'),
  wr('Michael Wilson', 'ARI', 4.6, 60, 0.3, 0, 'balanced'),
  wr('Chris Godwin', 'TB', 5.0, 62, 0.3, 2, 'steady'),
  wr('Brian Thomas Jr.', 'JAX', 4.2, 64, 0.36, 0, 'volatile'),
  wr('Jayden Reed', 'GB', 4.4, 58, 0.32, 6, 'volatile'),
  wr('Quentin Johnston', 'LAC', 4.0, 62, 0.34, 0, 'volatile'),
  wr('Jakobi Meyers', 'JAX', 4.6, 58, 0.28, 0, 'steady'),
  wr('Josh Downs', 'KC', 5.0, 60, 0.3, 2, 'steady'),
  wr('Jordan Addison', 'MIN', 4.2, 60, 0.36, 0, 'volatile'),
  wr('Xavier Worthy', 'KC', 3.8, 56, 0.3, 8, 'volatile'),
  wr('Matthew Golden', 'GB', 4.0, 56, 0.3, 2, 'balanced'),
  wr('Stefon Diggs', 'WAS', 4.4, 54, 0.28, 0, 'steady'),
  wr('Khalil Shakir', 'BUF', 4.6, 52, 0.26, 2, 'steady'),
  wr("Wan'Dale Robinson", 'TEN', 5.2, 54, 0.22, 4, 'steady'),
  wr('Jayden Higgins', 'HOU', 4.0, 54, 0.3, 0, 'balanced'),
  wr('Travis Hunter', 'JAX', 4.2, 56, 0.28, 2, 'volatile'),
  wr('Keon Coleman', 'BUF', 3.6, 52, 0.32, 0, 'volatile'),
  wr('Jordan Watkins', 'SF', 1.5, 29, 0.09, 2, 'volatile'),
  wr('Ricky Pearsall', 'SF', 3.6, 50, 0.28, 2, 'balanced'),
  wr('Darnell Mooney', 'NYG', 3.6, 52, 0.28, 0, 'volatile'),
  wr('Romeo Doubs', 'NE', 3.8, 50, 0.3, 0, 'balanced'),
  wr('Dontayvion Wicks', 'PHI', 3.4, 48, 0.26, 0, 'volatile'),
  wr('Rashid Shaheed', 'SEA', 3.2, 52, 0.28, 4, 'volatile'),
  wr('Cooper Kupp', 'SEA', 4.2, 48, 0.26, 0, 'steady'),
  wr('Deebo Samuel', 'SF', 3.8, 46, 0.26, 18, 'volatile'),
  wr('Calvin Ridley', 'TEN', 3.8, 54, 0.3, 0, 'volatile'),
  wr('Jerry Jeudy', 'CLE', 4.0, 52, 0.26, 0, 'balanced'),
  wr('Cyrus Allen', 'KC', 1.0, 17, 0.14, 0, 'volatile'),
  wr('Tre Harris', 'LAC', 3.4, 48, 0.26, 0, 'balanced'),
  wr('Elic Ayomanor', 'TEN', 3.4, 48, 0.26, 0, 'volatile'),
  wr('Xavier Legette', 'CAR', 3.4, 46, 0.24, 2, 'volatile'),
  wr('Jalen Coker', 'CAR', 3.6, 46, 0.24, 0, 'balanced'),
  wr('Marvin Mims', 'DEN', 2.8, 46, 0.24, 6, 'volatile'),
  wr('Troy Franklin', 'DEN', 3.2, 46, 0.24, 0, 'volatile'),
  wr('Tory Horton', 'SEA', 3.2, 44, 0.24, 2, 'volatile'),
  wr('Isaac TeSlaa', 'DET', 2.8, 42, 0.26, 0, 'volatile'),
  wr('Jaylin Noel', 'HOU', 3.2, 42, 0.22, 4, 'volatile'),
  wr('Malik Washington', 'MIA', 3.8, 42, 0.2, 4, 'balanced'),
  wr('Adonai Mitchell', 'NYJ', 3.2, 46, 0.26, 0, 'volatile'),
  wr('Pat Bryant', 'DEN', 3.0, 42, 0.22, 0, 'balanced'),
  wr('Savion Williams', 'GB', 2.6, 36, 0.18, 10, 'volatile'),

  te('Brock Bowers', 'LV', 6.4, 74, 0.42, 'balanced'),
  te('Trey McBride', 'ARI', 6.8, 70, 0.38, 'steady'),
  te('Colston Loveland', 'CHI', 5.4, 62, 0.4, 'balanced'),
  te('Tyler Warren', 'IND', 5.2, 58, 0.36, 'balanced'),
  te('Tucker Kraft', 'GB', 4.6, 54, 0.38, 'balanced'),
  te('Sam LaPorta', 'DET', 5.0, 56, 0.4, 'balanced'),
  te('George Kittle', 'SF', 4.4, 56, 0.4, 'volatile'),
  te('Kyle Pitts', 'ATL', 4.6, 54, 0.3, 'volatile'),
  te('Harold Fannin', 'CLE', 4.8, 52, 0.32, 'balanced'),
  te('Dalton Kincaid', 'BUF', 4.4, 50, 0.32, 'balanced'),
  te('Travis Kelce', 'KC', 4.6, 52, 0.3, 'steady'),
  te('Isaiah Likely', 'NYG', 4.4, 50, 0.34, 'balanced'),
  te('Dallas Goedert', 'PHI', 4.2, 48, 0.32, 'steady'),
  te('Hunter Henry', 'NE', 4.0, 46, 0.34, 'steady'),
  te('Mark Andrews', 'BAL', 4.0, 46, 0.36, 'balanced'),
  te('Jake Ferguson', 'DAL', 4.4, 44, 0.28, 'steady'),
  te('Juwan Johnson', 'NO', 4.2, 46, 0.3, 'balanced'),
  te('T.J. Hockenson', 'MIN', 4.2, 44, 0.26, 'steady'),
  te('Evan Engram', 'DEN', 4.4, 42, 0.22, 'steady'),
  te('Mike Gesicki', 'CIN', 3.6, 42, 0.3, 'volatile'),
  te('David Njoku', 'LAC', 3.6, 40, 0.28, 'balanced'),
  te('Pat Freiermuth', 'PIT', 3.8, 40, 0.26, 'steady'),
  te('Dalton Schultz', 'HOU', 4.0, 42, 0.26, 'steady'),
  te('Cade Otton', 'TB', 4.0, 40, 0.24, 'steady'),
  te('Chigoziem Okonkwo', 'WAS', 3.6, 40, 0.24, 'balanced'),
  te('Brenton Strange', 'JAX', 3.6, 38, 0.26, 'balanced'),
  te('Theo Johnson', 'NYG', 3.4, 36, 0.26, 'balanced'),
  te("Ja'Tavion Sanders", 'CAR', 3.4, 36, 0.24, 'balanced'),
  te('Mason Taylor', 'NYJ', 3.6, 38, 0.22, 'balanced'),
  te('Oronde Gadsden', 'LAC', 3.4, 40, 0.26, 'volatile'),
  te('Jonnu Smith', 'GB', 3.2, 34, 0.24, 'balanced'),
  te('Zach Ertz', 'PHI', 3.4, 32, 0.22, 'steady'),

  k("Ka'imi Fairbairn", 'HOU', 0.85, 0.7, 0.35, 2.4),
  k('Brandon Aubrey', 'DAL', 0.8, 0.72, 0.42, 2.5),
  k('Tyler Bass', 'BUF', 0.82, 0.64, 0.28, 2.5),
  k('Spencer Shrader', 'IND', 0.84, 0.66, 0.3, 2.3),
  k('Will Reichard', 'MIN', 0.8, 0.62, 0.28, 2.3),
  k('Evan McPherson', 'CIN', 0.78, 0.64, 0.32, 2.4),
  k('Jason Sanders', 'NYJ', 0.8, 0.6, 0.26, 2.1),
  k('Chase McLaughlin', 'TB', 0.78, 0.62, 0.3, 2.3),
  k('Cairo Santos', 'CHI', 0.82, 0.58, 0.22, 2.4),
  k('Wil Lutz', 'DEN', 0.8, 0.6, 0.24, 2.2),
  k('Brandon McManus', 'LAR', 0.76, 0.62, 0.3, 2.4),
  k('Jason Myers', 'SEA', 0.8, 0.6, 0.26, 2.3),
  k('Cam Little', 'JAX', 0.78, 0.64, 0.32, 2.3),
  k('Riley Patterson', 'WAS', 1.44, 0.11, 0.0, 1.78),
  k('Eddy Pineiro', 'SF', 0.78, 0.58, 0.24, 2.3),
  k('Trey Smack', 'GB', 0.76, 0.56, 0.22, 2.2),
  k('Chris Boswell', 'PIT', 0.8, 0.62, 0.28, 2.1),
  k('Jake Bates', 'DET', 0.74, 0.64, 0.34, 2.5),
  k('Matt Gay', 'LV', 0.76, 0.58, 0.24, 2.0),
  k('Andre Szmyt', 'CLE', 0.78, 0.56, 0.22, 2.0),
  k('Justin Tucker', 'KC', 0.8, 0.66, 0.3, 2.4),
  k('Cameron Dicker', 'LAC', 0.82, 0.64, 0.28, 2.2),
  k('Jake Moody', 'ATL', 0.33, 0.17, 0.17, 1.33),
  k('Tyler Loop', 'BAL', 0.8, 0.6, 0.26, 2.4),

  dst('SEA', 'Seahawks', 2.8, 0.9, 0.7, 0.12, 17.5),
  dst('MIN', 'Vikings', 2.7, 0.85, 0.65, 0.1, 18.2),
  dst('KC', 'Chiefs', 2.5, 0.8, 0.6, 0.1, 18.8),
  dst('LAR', 'Rams', 2.6, 0.8, 0.62, 0.1, 19.0),
  dst('PIT', 'Steelers', 2.6, 0.78, 0.64, 0.11, 19.4),
  dst('JAX', 'Jaguars', 2.4, 0.82, 0.6, 0.1, 19.6),
  dst('CLE', 'Browns', 2.5, 0.76, 0.62, 0.1, 20.0),
  dst('TB', 'Buccaneers', 2.4, 0.74, 0.58, 0.09, 20.2),
  dst('HOU', 'Texans', 2.5, 0.8, 0.6, 0.1, 19.8),
  dst('CHI', 'Bears', 2.3, 0.74, 0.58, 0.09, 20.6),
  dst('DEN', 'Broncos', 2.6, 0.78, 0.6, 0.1, 19.2),
  dst('SF', '49ers', 2.4, 0.76, 0.6, 0.1, 19.5),
  dst('CIN', 'Bengals', 2.2, 0.7, 0.55, 0.08, 21.4),
  dst('IND', 'Colts', 2.2, 0.72, 0.56, 0.08, 21.2),
  dst('BUF', 'Bills', 2.3, 0.74, 0.58, 0.09, 20.8),
  dst('NYJ', 'Jets', 2.3, 0.72, 0.56, 0.09, 21.0),
  dst('NE', 'Patriots', 2.2, 0.7, 0.55, 0.08, 21.5),
  dst('MIA', 'Dolphins', 2.1, 0.68, 0.54, 0.08, 22.0),
  dst('GB', 'Packers', 2.3, 0.74, 0.58, 0.09, 20.4),
  dst('NYG', 'Giants', 2.2, 0.7, 0.55, 0.08, 21.8),
  dst('LAC', 'Chargers', 2.1, 0.68, 0.52, 0.08, 22.4),
  dst('BAL', 'Ravens', 2.3, 0.76, 0.58, 0.1, 20.6),
  dst('ARI', 'Cardinals', 2.0, 0.66, 0.52, 0.08, 22.8),
  dst('PHI', 'Eagles', 2.2, 0.7, 0.54, 0.09, 22.2),
  dst('WAS', 'Commanders', 2.1, 0.68, 0.54, 0.08, 22.0),
  dst('NO', 'Saints', 2.0, 0.66, 0.52, 0.08, 23.0),
  dst('ATL', 'Falcons', 2.0, 0.64, 0.5, 0.08, 23.2),
  dst('CAR', 'Panthers', 1.9, 0.62, 0.5, 0.07, 23.6),
  dst('DET', 'Lions', 2.1, 0.68, 0.52, 0.08, 23.4),
  dst('LV', 'Raiders', 1.9, 0.62, 0.5, 0.07, 23.8),
  dst('DAL', 'Cowboys', 2.0, 0.66, 0.52, 0.08, 23.5),
  dst('TEN', 'Titans', 1.8, 0.58, 0.48, 0.06, 24.6),

  // Week 17 2026 additions: remaining starting kickers plus fantasy-relevant depth.
  k('Charlie Smyth', 'NO', 0.81, 0.54, 0.27, 2.85),
  k('Ryan Fitzgerald', 'CAR', 0.8, 0.46, 0.29, 2.45),
  k('Joey Slye', 'TEN', 0.84, 0.42, 0.3, 2.31),
  k('Chad Ryland', 'ARI', 0.72, 0.41, 0.25, 2.05),
  k('Andy Borregales', 'NE', 0.69, 0.37, 0.18, 2.22),
  k('Daniel Carlson', 'MIA', 0.56, 0.36, 0.24, 1.86),
  k('Jake Elliott', 'PHI', 0.61, 0.3, 0.22, 2.01),
  k('Ben Sauls', 'NYG', 0.78, 0.42, 0.18, 2.1),
  qb('Kirk Cousins', 'MIN', 242, 2.02, 0.69, 5, 0.11, 'balanced'),
  qb('Spencer Rattler', 'NO', 223, 1.69, 0.74, 19, 0.19, 'balanced'),
  qb('Tommy DeVito', 'NE', 211, 1.41, 0.66, 16, 0.11, 'balanced'),
  qb('Carson Beck', 'ARI', 234, 1.22, 1.34, 9, 0.08, 'balanced'),
  rb('Jonah Coleman', 'DEN', 52, 0.8, 2.2, 15, 0.06, 'balanced'),
  qb('Mason Rudolph', 'PIT', 217, 0.5, 0.5, 7, 0.25, 'steady'),
  wr('KC Concepcion Jr.', 'CLE', 4.3, 59, 0.23, 4, 'balanced'),
  wr('Caleb Douglas', 'MIA', 3.7, 66, 0.27, 0, 'balanced'),
  wr('Harrison Wallace III', 'ARI', 4.3, 54, 0.33, 0, 'balanced'),
  wr('Denzel Boston', 'CLE', 3.2, 56, 0.36, 1, 'volatile'),
  qb('Jalen Hurts', 'PHI', 228, 1.55, 0.55, 34, 0.52, 'balanced'),
  rb('Samaje Perine', 'CIN', 40, 0.42, 1.7, 16, 0.12, 'volatile'),
  rb('Justice Hill', 'BAL', 48, 0.29, 2.3, 13, 0.03, 'balanced'),
  wr('Tre Tucker', 'LV', 2.8, 50, 0.34, 1, 'volatile'),
  rb('Jawhar Jordan', 'HOU', 47, 0.47, 1.1, 7, 0.05, 'balanced'),
  wr('Keenan Allen', 'SF', 4.0, 46, 0.14, 0, 'balanced'),
  wr('Devaughn Vele', 'NO', 3.1, 40, 0.38, 0, 'volatile'),
  wr('Omar Cooper Jr.', 'NYJ', 3.0, 42, 0.28, 1, 'volatile'),
  wr('Antonio Williams', 'WAS', 3.7, 44, 0.15, 1, 'balanced'),
  wr('Reggie Virgil', 'ARI', 3.3, 42, 0.26, 0, 'volatile'),
  te('Tommy Tremble', 'CAR', 3.7, 35, 0.31, 'balanced'),
  wr('Xavier Restrepo', 'TEN', 3.8, 37, 0.24, 0, 'balanced'),
  rb('Tyrone Tracy Jr.', 'NYG', 23, 0.37, 1.9, 15, 0.15, 'balanced'),
  wr('Jordyn Tyson', 'NO', 3.3, 37, 0.26, 0, 'volatile'),
  wr('Malachi Fields', 'NYG', 2.5, 45, 0.22, 0, 'volatile'),
  wr('Ryan Flournoy', 'DAL', 3.1, 38, 0.21, 0, 'volatile'),
  wr('DeMario Douglas', 'NE', 2.8, 38, 0.26, 1, 'volatile'),
  wr('Mack Hollins', 'NE', 3.0, 38, 0.22, 0, 'volatile'),
  wr('Ted Hurst III', 'TB', 2.4, 35, 0.29, 0, 'volatile'),
  rb('Sean Tucker', 'TB', 36, 0.35, 1.0, 7, 0.06, 'volatile'),
  rb('Audric Estime', 'NO', 30, 0.32, 1.3, 10, 0.08, 'volatile'),
  te('Gunnar Helm', 'TEN', 3.6, 32, 0.14, 'balanced'),
  te('Greg Dulcich', 'MIA', 3.2, 35, 0.12, 'balanced'),
  te('Michael Mayer', 'LV', 3.1, 34, 0.12, 'balanced'),
  wr('Laquon Treadwell', 'IND', 2.3, 37, 0.18, 0, 'volatile'),
  wr('Makai Lemon', 'PHI', 3.1, 35, 0.07, 0, 'volatile'),
  ...EXTRA_PLAYERS,
]

const seen = new Set<string>()
for (const player of PLAYERS) {
  if (seen.has(player.id)) {
    throw new Error(`Duplicate player id ${player.id}`)
  }
  seen.add(player.id)
}

let catalogRevision = 0
const BY_ID = new Map(PLAYERS.map((player) => [player.id, player]))

export function playerCount(): number {
  return PLAYERS.length
}

export function skillCount(): number {
  return PLAYERS.filter((player) => player.pos !== 'K' && player.pos !== 'DST').length
}

export const PLAYER_COUNT = PLAYERS.length
export const SKILL_COUNT = PLAYERS.filter((player) => player.pos !== 'K' && player.pos !== 'DST').length

export function playerCatalogRevision(): number {
  return catalogRevision
}

export function bumpPlayerCatalog(): void {
  catalogRevision += 1
}

export function reindexPlayers(): void {
  BY_ID.clear()
  for (const player of PLAYERS) BY_ID.set(player.id, player)
}

export function playerById(id: string): Player | undefined {
  return BY_ID.get(id)
}
