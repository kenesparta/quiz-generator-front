"use client";

import { useCallback, useEffect, useState } from "react";
import { BASE_URL, handleUnauthorized } from "@/config/api";
import type {
  CreatePsicologoRequest,
  PsicologoListItem,
  UpdatePsicologoRequest,
} from "@/types/psicologo";
import { generateUUID } from "@/utils/uuid";

interface PsicologoListResponseItem {
  id: string;
  nombre: string;
  primer_apellido: string;
  segundo_apellido: string;
  documento: string;
  especialidad: string;
  colegiatura: string;
  _links: Record<string, { href: string; method: string }>;
}

interface PsicologoListResponse {
  _links: { self: { href: string; method: string } };
  items: PsicologoListResponseItem[];
}

interface UsePsicologoReturn {
  psicologos: PsicologoListItem[];
  isLoading: boolean;
  isCreating: boolean;
  isUpdating: boolean;
  isDeleting: boolean;
  error: string | null;
  clearError: () => void;
  createPsicologo: (data: CreatePsicologoRequest) => Promise<boolean>;
  updatePsicologo: (
    id: string,
    data: UpdatePsicologoRequest,
  ) => Promise<boolean>;
  deletePsicologo: (id: string) => Promise<boolean>;
  refetch: () => Promise<void>;
}

export const usePsicologo = (): UsePsicologoReturn => {
  const [psicologos, setPsicologos] = useState<PsicologoListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPsicologos = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${BASE_URL}/psicologos`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
      });

      handleUnauthorized(response);
      if (!response.ok) {
        setError("Error al obtener los psicólogos");
        return;
      }

      const data: PsicologoListResponse = await response.json();
      const mapped: PsicologoListItem[] = data.items.map((item) => ({
        id: item.id,
        documento: item.documento,
        nombre: item.nombre,
        primer_apellido: item.primer_apellido,
        segundo_apellido: item.segundo_apellido,
        especialidad: item.especialidad,
        colegiatura: item.colegiatura,
      }));
      setPsicologos(mapped);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al cargar los psicólogos",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const createPsicologo = async (
    data: CreatePsicologoRequest,
  ): Promise<boolean> => {
    setIsCreating(true);
    setError(null);

    try {
      const token = localStorage.getItem("token");
      const uuid = generateUUID();
      const response = await fetch(`${BASE_URL}/psicologos/${uuid}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        handleUnauthorized(response);
        const errorData = await response.json().catch(() => ({}));
        setError(errorData.error || "Error al crear el psicólogo");
        return false;
      }

      await fetchPsicologos();
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al crear el psicólogo",
      );
      return false;
    } finally {
      setIsCreating(false);
    }
  };

  const updatePsicologo = async (
    id: string,
    data: UpdatePsicologoRequest,
  ): Promise<boolean> => {
    setIsUpdating(true);
    setError(null);

    try {
      const token = localStorage.getItem("token");
      const payload: UpdatePsicologoRequest = {
        nombre: data.nombre,
        primer_apellido: data.primer_apellido,
        segundo_apellido: data.segundo_apellido,
        documento: data.documento,
        especialidad: data.especialidad,
        colegiatura: data.colegiatura,
        ...(data.password ? { password: data.password } : {}),
      };
      const response = await fetch(
        `${BASE_URL}/psicologos/${encodeURIComponent(id)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(token && { Authorization: `Bearer ${token}` }),
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        handleUnauthorized(response);
        const errorData = await response.json().catch(() => ({}));
        setError(errorData.error || "Error al actualizar el psicólogo");
        if (response.status === 404) {
          setPsicologos((prev) => prev.filter((p) => p.id !== id));
        }
        return false;
      }

      await fetchPsicologos();
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al actualizar el psicólogo",
      );
      return false;
    } finally {
      setIsUpdating(false);
    }
  };

  const deletePsicologo = async (id: string): Promise<boolean> => {
    setIsDeleting(true);
    setError(null);

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(
        `${BASE_URL}/psicologos/${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: {
            ...(token && { Authorization: `Bearer ${token}` }),
          },
        },
      );

      if (!response.ok) {
        handleUnauthorized(response);
        const errorData = await response.json().catch(() => ({}));
        setError(errorData.error || "Error al eliminar el psicólogo");
        // 404: it was already deleted (another tab or admin), so the row is stale.
        if (response.status === 404) {
          setPsicologos((prev) => prev.filter((p) => p.id !== id));
        }
        return false;
      }

      setPsicologos((prev) => prev.filter((p) => p.id !== id));
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error al eliminar el psicólogo",
      );
      return false;
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    void fetchPsicologos();
  }, [fetchPsicologos]);

  return {
    psicologos,
    isLoading,
    isCreating,
    isUpdating,
    isDeleting,
    error,
    clearError: () => setError(null),
    createPsicologo,
    updatePsicologo,
    deletePsicologo,
    refetch: fetchPsicologos,
  };
};
