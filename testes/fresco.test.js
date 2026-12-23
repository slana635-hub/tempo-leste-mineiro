const test = require("node:test");
const assert = require("node:assert");
const R = require("../regras.js");

const M = ["best_match", "ecmwf_ifs025", "gfs_seamless", "icon_seamless"];
const HORARIAS = ["precipitation", "precipitation_probability", "temperature_2m", "apparent_temperature", "relative_humidity_2m", "wind_speed_10m", "weather_code", "wind_direction_10m", "is_day"];
const DIARIAS = ["precipitation_sum", "temperature_2m_max", "temperature_2m_min", "precipitation_probability_max", "uv_index_max", "sunrise", "sunset", "weather_code"];
const horas = ["2026-12-21T00:00", "2026-12-22T00:00", "2026-12-22T01:00"];
const dias = ["2026-12-21", "2026-12-22", "2026-12-23"];
const resposta = { hourly: { time: horas }, daily: { time: dias } };
M.forEach((m, k) => {
  HORARIAS.forEach((v) => { resposta.hourly[`${v}_${m}`] = [k, k + 1, k + 2]; });
  DIARIAS.forEach((v) => { resposta.daily[`${v}_${m}`] = [k * 10, k * 10 + 1, k * 10 + 2]; });
});

test("uma resposta de um lugar vira séries por modelo e quadro diário a partir de hoje", () => {
  const f = R.doLugar(resposta, "2026-12-22", 7);
  assert.deepStrictEqual(f.horas, horas);
  assert.deepStrictEqual(f.series.ecmwf_ifs025.chuva, [1, 2, 3]);
  assert.deepStrictEqual(f.series.best_match.ceu, [0, 1, 2]);
  assert.deepStrictEqual(f.det.dias, ["2026-12-22", "2026-12-23"]);
  assert.deepStrictEqual(f.det.daily[0].uv_index_max, [1, 2]);
  assert.deepStrictEqual(f.det.modelos[0].temperature_2m_max_gfs_seamless, [21, 22]);
  const d = R.detalhe(f.det, { horas: f.horas, series: [f.series.best_match] }, 0, { data: "2026-12-22", hora: 1 }, 7);
  assert.strictEqual(d.current.temperature_2m, 2);
});

test("resposta sem o dia de hoje ou sem algum modelo é recusada", () => {
  assert.strictEqual(R.doLugar(resposta, "2027-01-01", 7), null);
  assert.strictEqual(R.doLugar({ hourly: { time: horas }, daily: { time: dias } }, "2026-12-22", 7), null);
});
