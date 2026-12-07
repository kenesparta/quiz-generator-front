"use client";

import { useCallback, useEffect, useState } from "react";
import { BASE_URL, handleUnauthorized } from "@/config/api";
import type { EvaluationResponse } from "@/types/evaluacion";

const esErrorTiempoExcedido = (mensaje: string | undefined) =>
  typeof mensaje === "string" && mensaje.toLowerCase().includes("excedido");

export const useRespuestaEvaluacion = (
  postulanteId: string | null,
  revisionId: string | null,
) => {
  const [initialResponses, setInitialResponses] =
    useState<EvaluationResponse | null>(null);
  const [responses, setResponses] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [timeExceeded, setTimeExceeded] = useState(false);

  useEffect(() => {
    const loadEvaluation = async () => {
      try {
        if (!postulanteId) {
          setError(
            "No se encontró ID de postulante. Por favor, inicie sesión.",
          );
          setLoading(false);
          return;
        }

        setError(null);
        setLoading(true);

        const token = localStorage.getItem("token");
        const response = await fetch(`${BASE_URL}/respuestas/${revisionId}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            ...(token && { Authorization: `Bearer ${token}` }),
          },
        });

        handleUnauthorized(response);
        if (!response.ok) {
          setError(`Error ${response.status}: ${response.statusText}`);
          return;
        }

        const data: EvaluationResponse = await response.json();
        setInitialResponses(data);
        setTimeExceeded(data.estado === "tiempo_excedido");

        // Initialize responses with existing answers
        const initialAnswers: Record<string, string[]> = {};
        data.evaluacion.examenes.forEach((exam) => {
          exam.preguntas.forEach((question) => {
            initialAnswers[question.id] = question.respuestas || [];
          });
        });
        setResponses(initialAnswers);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Error al cargar la evaluación",
        );
      } finally {
        setLoading(false);
      }
    };

    void loadEvaluation();
  }, [postulanteId, revisionId]);

  const markTimeExceeded = useCallback(async () => {
    setTimeExceeded(true);
    if (!revisionId) return;
    try {
      const token = localStorage.getItem("token");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(token && { Authorization: `Bearer ${token}` }),
      };
      const res = await fetch(`${BASE_URL}/respuestas/${revisionId}`, {
        method: "GET",
        headers,
      });
      if (res.ok) {
        const data = (await res.json()) as EvaluationResponse;
        if (data.estado === "en_proceso") {
          await new Promise((resolve) => setTimeout(resolve, 350));
          await fetch(`${BASE_URL}/respuestas/${revisionId}`, {
            method: "GET",
            headers,
          });
        }
      }
    } catch {
      // El backend también vence las hojas en segundo plano y en el siguiente acceso.
    }
  }, [revisionId]);

  const updateResponse = async (
    _postulanteId: string | null,
    questionId: string,
    response: string[],
  ) => {
    if (!initialResponses) return;

    const exam = initialResponses.evaluacion.examenes.find((exam) =>
      exam.preguntas.some((q) => q.id === questionId),
    );

    if (!exam) {
      console.error("Could not find exam for question:", questionId);
      return;
    }

    try {
      const requestBody = {
        respuestas: response,
      };
      const token = localStorage.getItem("token");
      const apiResponse = await fetch(
        `${BASE_URL}/respuestas/${initialResponses.id}/examenes/${exam.id}/preguntas/${questionId}/contestaciones`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token && { Authorization: `Bearer ${token}` }),
          },
          body: JSON.stringify(requestBody),
        },
      );

      handleUnauthorized(apiResponse);
      if (!apiResponse.ok) {
        const body = (await apiResponse.json().catch(() => ({}))) as {
          error?: string;
        };
        if (apiResponse.status === 409 && esErrorTiempoExcedido(body.error)) {
          setTimeExceeded(true);
          return;
        }
        setError(
          body.error ||
            `Error ${apiResponse.status}: ${apiResponse.statusText}`,
        );
        return;
      }

      setResponses((prev) => ({
        ...prev,
        [questionId]: response,
      }));
    } catch (err) {
      console.error("Error updating response:", err);
      setError(err instanceof Error ? err.message : "Error updating response");
    }
  };

  const submitEvaluation = async (postulanteId: string | null) => {
    if (!initialResponses) return;

    if (!postulanteId) {
      setError("No se encontró ID de postulante");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(
        `${BASE_URL}/respuestas/${initialResponses.id}/estado`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token && { Authorization: `Bearer ${token}` }),
          },
          body: JSON.stringify({
            accion: "finalizar",
          }),
        },
      );

      handleUnauthorized(response);
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        if (response.status === 409 && esErrorTiempoExcedido(body.error)) {
          setTimeExceeded(true);
          return "tiempo_excedido" as const;
        }
        const errorMsg =
          body.error || `Error ${response.status}: ${response.statusText}`;
        setError(errorMsg);
        throw new Error(errorMsg);
      }
      return "finalizado" as const;
    } finally {
      setSubmitting(false);
    }
  };

  return {
    initialResponses,
    responses,
    loading,
    error,
    submitting,
    timeExceeded,
    markTimeExceeded,
    updateResponse,
    submitEvaluation,
  };
};
