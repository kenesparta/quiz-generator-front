import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { MONGO, MONGO_RUN_FILE } from "./env.js";

/** Actualiza `fecha_tiempo_inicio` de una hoja en el contenedor MongoDB de e2e. */
export const actualizarFechaInicioRespuesta = (respuestaId, fechaRfc3339) => {
  const { password } = JSON.parse(readFileSync(MONGO_RUN_FILE, "utf8"));
  const script = `JSON.stringify(db.respuesta.updateOne({ _id: ${JSON.stringify(respuestaId)} }, { $set: { fecha_tiempo_inicio: ${JSON.stringify(fechaRfc3339)} } }))`;
  execFileSync(
    "docker",
    [
      "exec",
      MONGO.container,
      "mongosh",
      "--quiet",
      "-u",
      MONGO.user,
      "-p",
      password,
      "--authenticationDatabase",
      "admin",
      "quizz",
      "--eval",
      script,
    ],
    { encoding: "utf8", stdio: "pipe" },
  );
};
