import { ADMIN, API_URL } from "../support/env.js";
import {
  apiRequests,
  captura,
  expect,
  nota,
  test,
  withToken,
} from "../support/fixtures.js";
import { textoDelPdf } from "../support/pdf.js";
import { crearPsicologo, login } from "../support/seed.js";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// The candidate must submit the exam before the review and the report.
test.describe.configure({ mode: "serial" });

test.describe("Flujos principales", () => {
  test("el administrador inicia sesión y recorre todas las páginas del panel", async ({
    page,
  }) => {
    await test.step("inicia sesión en /admin/login", async () => {
      await page.goto("/admin/login");
      await page.getByLabel("DNI").fill(ADMIN.documento);
      await page.getByLabel("Contraseña").fill(ADMIN.password);
      await page.getByRole("button", { name: "Ingresar al Sistema" }).click();
      await expect(page).toHaveURL("/admin/dashboard/evaluacion");
      await expect(page.getByText("Evaluación de seguridad")).toBeVisible();
    });
    await captura(page, "Panel: evaluaciones");

    for (const [ruta, enlace, contenido] of [
      ["examen", "Examen", page.getByText("Examen de seguridad")],
      [
        "postulante",
        "Postulante",
        page.getByRole("cell", { name: "Carla Candidata Prueba" }),
      ],
      [
        "asignaciones",
        "Asignaciones",
        page.getByRole("cell", { name: "Evaluación de seguridad" }),
      ],
      [
        "revision",
        "Revisión",
        page.getByRole("heading", { name: "Lista de Evaluaciones" }),
      ],
      [
        "psicologo",
        "Psicólogo",
        page.getByRole("cell", { name: "Pablo Psico Prueba" }),
      ],
    ]) {
      await test.step(`abre la página ${enlace}`, async () => {
        await page
          .getByRole("link", { name: enlace, exact: true })
          .first()
          .click();
        await expect(page).toHaveURL(`/admin/dashboard/${ruta}`);
        await expect(contenido).toBeVisible();
      });
    }

    await test.step("las asignaciones muestran la etiqueta de su estado", async () => {
      // The API sends "creado"; the page used to expect "Creado" and showed the raw value.
      await page
        .getByRole("link", { name: "Asignaciones", exact: true })
        .first()
        .click();
      await expect(
        page.getByRole("cell", { name: "Creado", exact: true }),
      ).toBeVisible();
    });
  });

  test("el psicólogo no ve ni abre la página de psicólogos", async ({
    page,
    seed,
  }) => {
    await test.step("inicia sesión como psicólogo", async () => {
      await page.goto("/admin/login");
      await page.getByLabel("DNI").fill(seed.psicologo.documento);
      await page.getByLabel("Contraseña").fill(seed.psicologo.password);
      await page.getByRole("button", { name: "Ingresar al Sistema" }).click();
      await expect(page).toHaveURL("/admin/dashboard/evaluacion");
    });
    await test.step("el menú no muestra Psicólogo", async () => {
      await expect(
        page.getByRole("link", { name: "Postulante" }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Psicólogo" })).toHaveCount(
        0,
      );
    });
    await captura(page, "Menú del psicólogo");
    await test.step("la URL directa lo devuelve al panel", async () => {
      await page.goto("/admin/dashboard/psicologo");
      await expect(page).toHaveURL("/admin/dashboard/evaluacion");
    });
  });

  test("el administrador registra psicólogo y postulante con IDs seguros", async ({
    page,
    context,
    adminToken,
  }) => {
    await withToken(context, adminToken);
    const llamadas = apiRequests(page);

    await test.step("registra un psicólogo", async () => {
      await page.goto("/admin/dashboard/psicologo");
      await page.getByRole("button", { name: "Agregar Psicólogo" }).click();
      const dialogo = page.getByRole("dialog");
      for (const [etiqueta, valor] of [
        ["Documento *", "61112222"],
        ["Nombre *", "Rosa"],
        ["Primer Apellido *", "Nueva"],
        ["Segundo Apellido *", "Psicóloga"],
        ["Especialidad *", "Clínica"],
        ["Colegiatura *", "CPP-999"],
        ["Contraseña *", "OtraClave#2026"],
      ]) {
        await dialogo.getByLabel(etiqueta, { exact: true }).fill(valor);
      }
      await captura(page, "Formulario de psicólogo");
      await dialogo.getByRole("button", { name: "Crear Psicólogo" }).click();
      await expect(
        page.getByText("El psicólogo se ha creado correctamente."),
      ).toBeVisible();
    });

    await test.step("la búsqueda por documento codifica el valor", async () => {
      await page.goto("/admin/dashboard/postulante");
      await page.getByRole("button", { name: "Agregar Postulante" }).click();
      const dialogo = page.getByRole("dialog");
      await dialogo
        .getByLabel("Documento *", { exact: true })
        .fill("8123&id=x");
      const busqueda = page.waitForRequest((req) =>
        req.url().includes("/postulantes?"),
      );
      await dialogo.getByTitle("Buscar postulante por documento").click();
      const url = (await busqueda).url();
      await nota("Búsqueda enviada a la API", url);
      expect(new URL(url).search).toBe("?documento=8123%26id%3Dx");
    });

    await test.step("registra un postulante", async () => {
      const dialogo = page.getByRole("dialog");
      await dialogo.getByLabel("Documento *", { exact: true }).fill("81234567");
      await dialogo.getByLabel("Nombre *", { exact: true }).fill("Luis");
      await dialogo
        .getByLabel("Primer Apellido *", { exact: true })
        .fill("Nuevo");
      await dialogo
        .getByLabel("Segundo Apellido *", { exact: true })
        .fill("Postulante");
      await dialogo
        .getByLabel("Fecha de Nacimiento *", { exact: true })
        .fill("1991-01-02");
      await dialogo.getByRole("button", { name: "Crear Postulante" }).click();
      await expect(
        page.getByText("El postulante se ha guardado correctamente."),
      ).toBeVisible();
    });

    await test.step("los IDs enviados son UUID v4", async () => {
      const ids = new Set(
        llamadas
          .filter((url) => /\/(psicologos|postulantes)\/[^/?]+$/.test(url))
          .map((url) => new URL(url).pathname.split("/").pop()),
      );
      await nota("IDs generados por el navegador", [...ids].join("\n"));
      expect(ids.size).toBe(2);
      for (const id of ids) expect(id).toMatch(UUID_V4);
    });
  });

  test("el postulante rinde la evaluación y el HTML de la pregunta no se ejecuta", async ({
    page,
    seed,
  }) => {
    await test.step("inicia sesión como postulante", async () => {
      await page.goto("/login");
      await page.getByLabel("DNI").fill(seed.postulante.documento);
      await page.getByLabel("Contraseña").fill(seed.postulante.password);
      await page
        .getByRole("button", { name: "Comenzar la Evaluación" })
        .click();
      await expect(page).toHaveURL("/evaluacion");
    });

    await test.step("inicia la evaluación asignada", async () => {
      await page.getByRole("button", { name: "Iniciar" }).click();
      await expect(page).toHaveURL(/\/evaluacion\/[0-9a-f-]{36}$/);
    });

    await test.step("la evaluación iniciada se puede continuar", async () => {
      // The API sends "en_proceso"; the card used to expect "en_progreso".
      await page.goto("/evaluacion");
      await expect(page.getByText("En Progreso")).toBeVisible();
      await page.getByRole("button", { name: "Continuar" }).click();
      await expect(page).toHaveURL(/\/evaluacion\/[0-9a-f-]{36}$/);
    });

    await test.step("el HTML de la pregunta se muestra como texto", async () => {
      await expect(page.getByText("segura")).toBeVisible();
      await expect(page.getByText('onerror="window.__xss')).toBeVisible();
    });

    await test.step("la imagen en base64 carga con la CSP activa", async () => {
      const imagen = page.getByAltText("Imagen de la pregunta");
      await expect(imagen).toBeVisible();
      expect(await imagen.evaluate((img) => img.naturalWidth)).toBe(40);
    });
    await captura(page, "Evaluación en curso");

    await test.step("responde las preguntas", async () => {
      // Controlled input: it only shows as checked once the answer is saved.
      await page.getByRole("radio", { name: "Uno" }).click();
      await expect(page.getByRole("radio", { name: "Uno" })).toBeChecked();
      await page.getByPlaceholder("Escriba su respuesta aquí...").fill("10");
      await expect(page.getByText("Respondida")).toHaveCount(2);
    });

    await test.step("envía la evaluación", async () => {
      await page.getByRole("button", { name: "Finalizar" }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /^Enviar/ })
        .click();
      await expect(page.getByText("¡Evaluación Enviada!")).toBeVisible();
    });
    await captura(page, "Evaluación enviada");

    await test.step("el código de la pregunta nunca se ejecutó", async () => {
      expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });
  });

  test("la revisión y el informe PDF no ejecutan el HTML de la pregunta", async ({
    page,
    context,
    psychologistToken,
    seed,
  }, testInfo) => {
    await withToken(context, psychologistToken);

    await test.step("abre la revisión del postulante", async () => {
      await page.goto("/admin/dashboard/revision");
      // The candidate's data comes from following the API's HATEOAS link.
      await expect(page.getByText("Carla Candidata Prueba")).toBeVisible();
      await page.getByRole("link", { name: "Revisar" }).click();
      await expect(page).toHaveURL(
        new RegExp(`/admin/dashboard/revision/.+/${seed.postulanteId}$`),
      );
      await expect(page.getByAltText("Imagen de la pregunta")).toBeVisible();
    });
    await captura(page, "Revisión de la evaluación");

    await test.step("finaliza la revisión como Apto", async () => {
      await page.getByRole("button", { name: "Apto", exact: true }).click();
      await page.getByRole("button", { name: "Finalizar" }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Finalizar" })
        .click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Aceptar" })
        .click();
      await expect(page).toHaveURL("/admin/dashboard/revision");
    });

    const ruta = testInfo.outputPath("informe-postulante.pdf");
    await test.step("genera y descarga el informe PDF", async () => {
      const descarga = page.waitForEvent("download");
      await page
        .getByRole("button", { name: "Generar Informe" })
        .first()
        .click();
      await (await descarga).saveAs(ruta);
      await testInfo.attach("Informe PDF generado por la aplicación", {
        path: ruta,
        contentType: "application/pdf",
      });
    });
    await captura(page, "Informe generado");

    await test.step("el código de la pregunta nunca se ejecutó", async () => {
      expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });

    await test.step("el PDF contiene la pregunta sin el HTML y la firma del psicólogo", async () => {
      const texto = await textoDelPdf(ruta);
      expect(texto).toContain("Pregunta segura");
      expect(texto).not.toContain("onerror");
      expect(texto).toContain("Pablo Psico Prueba");
      expect(texto).toContain("Colegiatura: CPP-1234");
    });
  });

  test("solo el administrador elimina psicólogos y la eliminación cierra su sesión", async ({
    page,
    context,
    api,
    adminToken,
    candidateToken,
  }) => {
    // Its own psychologists, so the seeded one stays for the other tests.
    const elena = {
      documento: "62223333",
      password: "ElenaE2E#2026",
      nombre: "Elena",
      primer_apellido: "Eliminable",
      segundo_apellido: "Prueba",
    };
    const mario = {
      documento: "63334444",
      password: "MarioE2E#2026",
      nombre: "Mario",
      primer_apellido: "Retirado",
      segundo_apellido: "Prueba",
    };
    const elenaId = await crearPsicologo(api, adminToken, elena);
    const marioId = await crearPsicologo(api, adminToken, mario);
    const tokenElena = await login(api, elena.documento, elena.password);
    const conToken = (token) => ({
      headers: { Authorization: `Bearer ${token}` },
    });

    await test.step("la API no deja eliminar psicólogos a quien no es administrador", async () => {
      const psicologo = await api.delete(
        `/psicologos/${elenaId}`,
        conToken(tokenElena),
      );
      const postulante = await api.delete(
        `/psicologos/${elenaId}`,
        conToken(candidateToken),
      );
      // Her token still works: the 403 comes from the role, not the session.
      const sesion = await api.get("/evaluaciones", conToken(tokenElena));
      await nota(
        "Respuestas de la API",
        [
          `DELETE /psicologos/{id} con token de psicólogo: ${psicologo.status()}`,
          `DELETE /psicologos/{id} con token de postulante: ${postulante.status()}`,
          `GET /evaluaciones con el token del psicólogo: ${sesion.status()}`,
        ].join("\n"),
      );
      expect(psicologo.status()).toBe(403);
      expect(postulante.status()).toBe(403);
      expect(sesion.status()).toBe(200);
    });

    await withToken(context, adminToken);
    const eliminaciones = [];
    page.on("request", (req) => {
      if (req.method() === "DELETE") eliminaciones.push(req.url());
    });
    const dialogo = page.getByRole("dialog");
    const filaElena = page
      .getByRole("row")
      .filter({ hasText: "Elena Eliminable Prueba" });

    await test.step("cancelar la confirmación no elimina nada", async () => {
      await page.goto("/admin/dashboard/psicologo");
      await filaElena.getByRole("button", { name: "Eliminar" }).click();
      await expect(dialogo).toContainText(
        "Se eliminará a Elena Eliminable Prueba (DNI 62223333) de forma definitiva y se cerrará su sesión. En los informes de las revisiones que calificó permanecerán su nombre y su colegiatura.",
      );
      await captura(page, "Confirmación antes de eliminar");
      await dialogo.getByRole("button", { name: "Cancelar" }).click();
      await expect(dialogo).toBeHidden();
      await expect(filaElena).toBeVisible();
      expect(eliminaciones).toEqual([]);
    });

    await test.step("al confirmar, el psicólogo sale de la lista", async () => {
      await filaElena.getByRole("button", { name: "Eliminar" }).click();
      const respuesta = page.waitForResponse(
        (res) => res.request().method() === "DELETE",
      );
      await dialogo
        .getByRole("button", { name: "Eliminar", exact: true })
        .click();
      expect((await respuesta).status()).toBe(204);
      await expect(dialogo).toContainText(
        "El psicólogo se ha eliminado correctamente.",
      );
      await dialogo.getByRole("button", { name: "Aceptar" }).click();
      await expect(filaElena).toHaveCount(0);
      expect(eliminaciones).toEqual([`${API_URL}/psicologos/${elenaId}`]);
    });
    await captura(page, "Lista sin el psicólogo eliminado");

    await test.step("su sesión se cerró y ya no puede iniciar sesión", async () => {
      const sesion = await api.get("/evaluaciones", conToken(tokenElena));
      const ingreso = await api.post("/login", {
        data: { documento: elena.documento, password: elena.password },
      });
      await nota(
        "Respuestas de la API tras eliminarlo",
        [
          `GET /evaluaciones con su token: ${sesion.status()}`,
          `POST /login con su contraseña: ${ingreso.status()}`,
        ].join("\n"),
      );
      expect(sesion.status()).toBe(401);
      expect(ingreso.status()).toBe(401);
    });

    await test.step("si ya lo eliminó otro administrador, muestra el error de la API y quita la fila", async () => {
      const filaMario = page
        .getByRole("row")
        .filter({ hasText: "Mario Retirado Prueba" });
      await expect(filaMario).toBeVisible();
      const previa = await api.delete(
        `/psicologos/${marioId}`,
        conToken(adminToken),
      );
      expect(previa.status()).toBe(204);
      await filaMario.getByRole("button", { name: "Eliminar" }).click();
      await dialogo
        .getByRole("button", { name: "Eliminar", exact: true })
        .click();
      await expect(page.getByText("Psicologo no encontrado")).toBeVisible();
      await expect(filaMario).toHaveCount(0);
    });
    await captura(page, "El psicólogo ya no existía: error de la API");
  });

  test("solo el administrador edita psicólogos desde el panel y cambiar su contraseña cierra su sesión", async ({
    page,
    context,
    api,
    adminToken,
    candidateToken,
    seed,
  }) => {
    const lucia = {
      documento: "64445555",
      password: "LuciaE2E#2026",
      nombre: "Lucía",
      primer_apellido: "Editable",
      segundo_apellido: "Prueba",
    };
    const luciaId = await crearPsicologo(api, adminToken, lucia);
    const tokenLucia = await login(api, lucia.documento, lucia.password);
    const conToken = (token) => ({
      headers: { Authorization: `Bearer ${token}` },
    });

    await test.step("ni psicólogo ni postulante pueden crear o editar psicólogos por API", async () => {
      const cuerpoEdicion = {
        nombre: "Intento",
        primer_apellido: "No",
        segundo_apellido: "Autorizado",
        documento: lucia.documento,
        especialidad: "Clínica",
        colegiatura: "CPP-000",
      };
      const putPsicologo = await api.put(`/psicologos/${luciaId}`, {
        ...conToken(tokenLucia),
        data: cuerpoEdicion,
      });
      const putPostulante = await api.put(`/psicologos/${luciaId}`, {
        ...conToken(candidateToken),
        data: cuerpoEdicion,
      });
      const postPsicologo = await api.post(
        "/psicologos/88888888-e5f6-7890-abcd-ef1234567890",
        {
          ...conToken(tokenLucia),
          data: {
            ...cuerpoEdicion,
            documento: "65556666",
            password: "OtraClave#2026",
          },
        },
      );
      await nota(
        "Bloqueo RBAC fuera de administración",
        [
          `PUT /psicologos/{id} con token de psicólogo: ${putPsicologo.status()}`,
          `PUT /psicologos/{id} con token de postulante: ${putPostulante.status()}`,
          `POST /psicologos/{id} con token de psicólogo: ${postPsicologo.status()}`,
        ].join("\n"),
      );
      expect(putPsicologo.status()).toBe(403);
      expect(putPostulante.status()).toBe(403);
      expect(postPsicologo.status()).toBe(403);
    });

    await withToken(context, adminToken);
    const dialogo = page.getByRole("dialog");

    await test.step("valida DNI de 8 dígitos y conflictos de DNI y colegiatura duplicados en el modal de edición", async () => {
      await page.goto("/admin/dashboard/psicologo");
      const filaLucia = page
        .getByRole("row")
        .filter({ hasText: "Lucía Editable Prueba" });
      await filaLucia.getByRole("button", { name: "Editar" }).click();
      await expect(
        dialogo.getByRole("heading", { name: "Editar Psicólogo" }),
      ).toBeVisible();
      await expect(
        dialogo.getByLabel("Documento *", { exact: true }),
      ).toHaveValue(lucia.documento);

      await dialogo.getByLabel("Documento *", { exact: true }).fill("1234567");
      await expect(
        dialogo.getByText("El DNI debe tener exactamente 8 dígitos numéricos."),
      ).toBeVisible();
      await expect(
        dialogo.getByRole("button", { name: "Guardar Cambios" }),
      ).toBeDisabled();

      // DNI que ya pertenece al psicólogo sembrado -> 409 en la API
      await dialogo
        .getByLabel("Documento *", { exact: true })
        .fill(seed.psicologo.documento);
      await dialogo.getByRole("button", { name: "Guardar Cambios" }).click();
      await expect(
        dialogo.getByText("Ya existe un registro con ese id o documento"),
      ).toBeVisible();
      await captura(page, "Conflicto de DNI duplicado al editar psicólogo");

      // Colegiatura que ya pertenece al psicólogo sembrado -> 409 en la API
      await dialogo
        .getByLabel("Documento *", { exact: true })
        .fill(lucia.documento);
      await dialogo
        .getByLabel("Colegiatura *", { exact: true })
        .fill(seed.psicologo.colegiatura);
      await dialogo.getByRole("button", { name: "Guardar Cambios" }).click();
      await expect(
        dialogo.getByText("Ya existe un psicologo con esa colegiatura"),
      ).toBeVisible();
      await captura(
        page,
        "Conflicto de colegiatura duplicada al editar psicólogo",
      );
    });

    await test.step("edita el perfil sin cambiar contraseña y conserva su sesión activa", async () => {
      await dialogo
        .getByLabel("Documento *", { exact: true })
        .fill(lucia.documento);
      await dialogo.getByLabel("Nombre *", { exact: true }).fill("Lucía María");
      await dialogo
        .getByLabel("Especialidad *", { exact: true })
        .fill("Neuropsicología");
      await dialogo
        .getByLabel("Colegiatura *", { exact: true })
        .fill("CPP-888");
      const peticionPut = page.waitForResponse(
        (res) =>
          res.request().method() === "PUT" &&
          res.url() === `${API_URL}/psicologos/${luciaId}`,
      );
      await dialogo.getByRole("button", { name: "Guardar Cambios" }).click();
      expect((await peticionPut).status()).toBe(200);
      await expect(dialogo).toContainText(
        "Los datos del psicólogo se han actualizado correctamente.",
      );
      await dialogo.getByRole("button", { name: "Aceptar" }).click();

      const filaActualizada = page
        .getByRole("row")
        .filter({ hasText: "Lucía María Editable Prueba" });
      await expect(filaActualizada).toContainText("Neuropsicología");
      await expect(filaActualizada).toContainText("CPP-888");
      await captura(page, "Psicólogo editado en la tabla");

      const sesionSigueActiva = await api.get(
        "/evaluaciones",
        conToken(tokenLucia),
      );
      expect(sesionSigueActiva.status()).toBe(200);
    });

    await test.step("cambiar la contraseña desde la edición cierra su sesión activa", async () => {
      const filaActualizada = page
        .getByRole("row")
        .filter({ hasText: "Lucía María Editable Prueba" });
      await filaActualizada.getByRole("button", { name: "Editar" }).click();
      await dialogo
        .getByLabel("Nueva Contraseña (opcional)", { exact: true })
        .fill("NuevaLucia#2026");
      const peticionPut = page.waitForResponse(
        (res) =>
          res.request().method() === "PUT" &&
          res.url() === `${API_URL}/psicologos/${luciaId}`,
      );
      await dialogo.getByRole("button", { name: "Guardar Cambios" }).click();
      expect((await peticionPut).status()).toBe(200);
      await dialogo.getByRole("button", { name: "Aceptar" }).click();

      const sesionAnterior = await api.get(
        "/evaluaciones",
        conToken(tokenLucia),
      );
      const loginViejo = await api.post("/login", {
        data: { documento: lucia.documento, password: lucia.password },
      });
      const loginNuevo = await api.post("/login", {
        data: { documento: lucia.documento, password: "NuevaLucia#2026" },
      });
      await nota(
        "Sesión y login tras cambio de contraseña",
        [
          `GET /evaluaciones con token anterior: ${sesionAnterior.status()}`,
          `POST /login con contraseña anterior: ${loginViejo.status()}`,
          `POST /login con contraseña nueva: ${loginNuevo.status()}`,
        ].join("\n"),
      );
      expect(sesionAnterior.status()).toBe(401);
      expect(loginViejo.status()).toBe(401);
      expect(loginNuevo.status()).toBe(200);
    });
  });
});
