"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PsicologoForm } from "@/components/admin/psicologo/PsicologoForm";
import { PsicologoTable } from "@/components/admin/psicologo/PsicologoTable";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { usePsicologo } from "@/hooks/admin/usePsicologo";
import type {
  CreatePsicologoRequest,
  PsicologoListItem,
} from "@/types/psicologo";
import { getRolFromJWT } from "@/utils/jwt";

const emptyFormData: CreatePsicologoRequest = {
  documento: "",
  nombre: "",
  primer_apellido: "",
  segundo_apellido: "",
  especialidad: "",
  colegiatura: "",
  password: "",
};

export default function PsicologoPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const {
    psicologos,
    isLoading,
    isCreating,
    isUpdating,
    isDeleting,
    error,
    createPsicologo,
    updatePsicologo,
    deletePsicologo,
    clearError,
  } = usePsicologo();
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [psicologoAEliminar, setPsicologoAEliminar] =
    useState<PsicologoListItem | null>(null);
  const [successDialog, setSuccessDialog] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [formData, setFormData] = useState<CreatePsicologoRequest>({
    ...emptyFormData,
  });

  useEffect(() => {
    const token = localStorage.getItem("token");
    const rol = getRolFromJWT(token);
    if (rol !== "admin") {
      router.replace("/admin/dashboard");
      setAuthorized(false);
      return;
    }
    setAuthorized(true);
  }, [router]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleOpenCreate = () => {
    clearError();
    setEditingId(null);
    setFormData({ ...emptyFormData });
    setShowForm(true);
  };

  const handleOpenEdit = (psicologo: PsicologoListItem) => {
    clearError();
    setEditingId(psicologo.id);
    setFormData({
      documento: psicologo.documento,
      nombre: psicologo.nombre,
      primer_apellido: psicologo.primer_apellido,
      segundo_apellido: psicologo.segundo_apellido,
      especialidad: psicologo.especialidad,
      colegiatura: psicologo.colegiatura,
      password: "",
    });
    setShowForm(true);
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setFormData({ ...emptyFormData });
    clearError();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      const ok = await updatePsicologo(editingId, {
        documento: formData.documento,
        nombre: formData.nombre,
        primer_apellido: formData.primer_apellido,
        segundo_apellido: formData.segundo_apellido,
        especialidad: formData.especialidad,
        colegiatura: formData.colegiatura,
        ...(formData.password ? { password: formData.password } : {}),
      });
      if (ok) {
        setSuccessDialog({
          title: "Psicólogo actualizado",
          message: "Los datos del psicólogo se han actualizado correctamente.",
        });
        setShowForm(false);
        setEditingId(null);
        setFormData({ ...emptyFormData });
      }
      return;
    }

    const ok = await createPsicologo(formData);
    if (ok) {
      setSuccessDialog({
        title: "Psicólogo registrado",
        message: "El psicólogo se ha creado correctamente.",
      });
      setShowForm(false);
      setFormData({ ...emptyFormData });
    }
  };

  const handleConfirmDelete = async () => {
    if (!psicologoAEliminar) return;
    const { id } = psicologoAEliminar;
    setPsicologoAEliminar(null);
    if (await deletePsicologo(id)) {
      setSuccessDialog({
        title: "Psicólogo eliminado",
        message: "El psicólogo se ha eliminado correctamente.",
      });
    }
  };

  if (authorized === null) {
    return (
      <div className="p-6">
        <p className="text-(--text-secondary) text-sm">
          Verificando permisos...
        </p>
      </div>
    );
  }

  if (!authorized) {
    return null;
  }

  return (
    <div className="p-6">
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-(--text-primary)">
            Psicólogos
          </h1>
          <p className="text-sm text-(--text-tertiary) mt-1">
            Solo los administradores pueden registrar, editar, listar y eliminar
            psicólogos.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenCreate}
          className="flex items-center gap-2 px-4 py-2 bg-(--primary) text-white rounded-md hover:bg-(--primary-dark) transition-colors text-sm font-medium cursor-pointer"
        >
          <svg
            aria-hidden="true"
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 4v16m8-8H4"
            />
          </svg>
          Agregar Psicólogo
        </button>
      </div>

      {!showForm && error && (
        <div className="flex items-center gap-2 bg-(--danger-light) border border-(--danger-border) text-(--danger) px-4 py-3 rounded-md mb-6 text-sm">
          <svg
            aria-hidden="true"
            className="w-4 h-4 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="10" />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 8v4m0 4h.01"
            />
          </svg>
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="bg-white rounded-lg shadow-[0_1px_2px_rgba(0,0,0,0.06)] border border-(--border-color-light) p-6">
          <p className="text-(--text-secondary) text-sm">
            Cargando psicólogos...
          </p>
        </div>
      ) : (
        <PsicologoTable
          psicologos={psicologos}
          searchQuery={searchQuery}
          isDeleting={isDeleting}
          onSearchChange={setSearchQuery}
          onEdit={handleOpenEdit}
          onDelete={setPsicologoAEliminar}
        />
      )}

      <PsicologoForm
        open={showForm}
        isEditMode={editingId !== null}
        formData={formData}
        isSubmitting={isCreating || isUpdating}
        error={error}
        onInputChange={handleInputChange}
        onSubmit={handleSubmit}
        onCancel={handleCancel}
      />

      <ConfirmDialog
        open={psicologoAEliminar !== null}
        title="Eliminar psicólogo"
        message={
          psicologoAEliminar
            ? `Se eliminará a ${[psicologoAEliminar.nombre, psicologoAEliminar.primer_apellido, psicologoAEliminar.segundo_apellido].filter(Boolean).join(" ")} (DNI ${psicologoAEliminar.documento}) de forma definitiva y se cerrará su sesión. En los informes de las revisiones que calificó permanecerán su nombre y su colegiatura.`
            : ""
        }
        variant="danger"
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPsicologoAEliminar(null)}
      />

      <ConfirmDialog
        open={successDialog !== null}
        title={successDialog?.title ?? ""}
        message={successDialog?.message ?? ""}
        variant="success"
        confirmLabel="Aceptar"
        cancelLabel=""
        onConfirm={() => setSuccessDialog(null)}
        onCancel={() => setSuccessDialog(null)}
      />
    </div>
  );
}
