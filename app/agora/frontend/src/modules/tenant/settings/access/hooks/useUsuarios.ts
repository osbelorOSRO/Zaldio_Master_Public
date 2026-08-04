import { useEffect, useMemo, useState } from "react";
import {
  obtenerUsuarios,
  actualizarUsuario,
  adminResetPassword,
  adminReset2FA,
  desbloquearUsuario,
  regenerarInvitacion,
  cancelarPreregistro,
  obtenerPhoneAccessUsuario,
  actualizarPhoneAccessUsuario,
} from "@/modules/tenant/settings/access/services/usuarioService";
import { preregistrarUsuario } from "@/modules/tenant/settings/access/services/authService";
import { obtenerRoles } from "@/modules/tenant/settings/access/services/rolService";
import type { Usuario, UsuarioPhoneAccess } from "@/modules/tenant/settings/access/types/usuario";
import type { Rol } from "@/modules/tenant/settings/access/types/rol";
import { useColumnVisibility } from "@/hooks/useColumnVisibility";
import {
  DEFAULT_COLS,
  newUiKey,
  norm,
  hasText,
  type ModalToken,
  type PhoneAccessRow,
  type ColKey,
} from "../components/helpers";

export function useUsuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Usuario>>({});
  const [modal, setModal] = useState<ModalToken | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [search, setSearch] = useState("");
  const [phoneAccessModal, setPhoneAccessModal] = useState<{
    user: Usuario;
    items: PhoneAccessRow[];
    loading: boolean;
    saving: boolean;
  } | null>(null);

  const { vis, colVisible, toggleCol, resetCols, showPicker, setShowPicker, pickerRef } =
    useColumnVisibility<ColKey>("cols_usuarios_v1", DEFAULT_COLS);

  useEffect(() => { cargar(); }, []);

  const cargar = async () => {
    const [u, r] = await Promise.all([obtenerUsuarios(), obtenerRoles()]);
    setUsuarios(u);
    setRoles(r);
  };

  const handleEdit   = (u: Usuario) => { setEditandoId(u.id); setForm(u); };
  const handleCancel = () => { setEditandoId(null); setForm({}); };
  const handleChange = (campo: keyof Usuario, valor: Usuario[keyof Usuario]) => setForm({ ...form, [campo]: valor });

  const handleGuardar = async () => {
    if (!form.username || !form.rol?.id) return;
    if (editandoId === 0) {
      const res = await preregistrarUsuario(form.username, form.rol.id);
      setModal({ titulo: "Código de invitación", token: res.invitationToken, expira: new Date(res.expiresAt).toLocaleString() });
    } else if (typeof editandoId === "number") {
      await actualizarUsuario(editandoId, { nombre: form.nombre, apellido: form.apellido, run: form.run, telefono: form.telefono, email: form.email, rol: form.rol });
    }
    await cargar();
    setEditandoId(null);
    setForm({});
  };

  const handleAgregar = () => {
    const nuevo: Usuario = { id: 0, username: "", nombre: "", apellido: "", run: "", telefono: "", email: "", creado_en: "", actualizado_en: "", creado_por_username: "", actualizado_por_username: "", rol: null, estado: "sin_invitacion" };
    setUsuarios([...usuarios, nuevo]);
    setEditandoId(0);
    setForm(nuevo);
  };

  const accionResetPassword       = async (id: number) => { const res = await adminResetPassword(id);       setModal({ titulo: "Código de reset de contraseña", token: res.resetToken,      expira: new Date(res.expiresAt).toLocaleString() }); };
  const accionReset2FA            = async (id: number) => { const res = await adminReset2FA(id);            setModal({ titulo: "Código de reset 2FA",           token: res.bypassToken,     expira: new Date(res.expiresAt).toLocaleString() }); };
  const accionDesbloquear         = async (id: number) => { await desbloquearUsuario(id); await cargar(); };
  const accionRegenerarInvitacion = async (id: number) => { const res = await regenerarInvitacion(id);      setModal({ titulo: "Nuevo código de invitación",    token: res.invitationToken, expira: new Date(res.expiresAt).toLocaleString() }); await cargar(); };
  const accionCancelarPreregistro = async (id: number) => { if (!confirm("¿Cancelar el preregistro de este usuario?")) return; await cancelarPreregistro(id); await cargar(); };

  const copiarToken = () => {
    if (!modal) return;
    navigator.clipboard.writeText(modal.token);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };

  const cerrarTokenModal = () => { setModal(null); setCopiado(false); };

  const abrirPhoneAccess = async (usuario: Usuario) => {
    setPhoneAccessModal({ user: usuario, items: [], loading: true, saving: false });
    try {
      const res = await obtenerPhoneAccessUsuario(usuario.id);
      setPhoneAccessModal({
        user: usuario,
        items: res.items.map((item) => ({ ...item, _uiKey: newUiKey() })),
        loading: false,
        saving: false,
      });
    } catch {
      setPhoneAccessModal({ user: usuario, items: [], loading: false, saving: false });
    }
  };

  const cerrarPhoneAccess = () => setPhoneAccessModal(null);

  const actualizarPhoneAccess = (index: number, patch: Partial<UsuarioPhoneAccess>) => {
    setPhoneAccessModal((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) => (i === index ? { ...item, ...patch } : item));
      return { ...prev, items };
    });
  };

  const agregarPhoneAccess = () => {
    setPhoneAccessModal((prev) =>
      prev
        ? {
            ...prev,
            items: [...prev.items, { phone: "", label: "", _uiKey: newUiKey() }],
          }
        : prev,
    );
  };

  const quitarPhoneAccess = (index: number) => {
    setPhoneAccessModal((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.filter((_, i) => i !== index),
          }
        : prev,
    );
  };

  const guardarPhoneAccess = async () => {
    if (!phoneAccessModal) return;
    setPhoneAccessModal((prev) => (prev ? { ...prev, saving: true } : prev));
    try {
      const payload: { phone: string; label: string | null }[] = [];
      for (const { phone, label } of phoneAccessModal.items) {
        if (phone.trim()) payload.push({ phone, label });
      }
      const res = await actualizarPhoneAccessUsuario(phoneAccessModal.user.id, payload);
      setPhoneAccessModal((prev) =>
        prev
          ? {
              ...prev,
              items: res.items.map((item) => ({ ...item, _uiKey: newUiKey() })),
              saving: false,
            }
          : prev,
      );
    } finally {
      setPhoneAccessModal((prev) => (prev ? { ...prev, saving: false } : prev));
    }
  };

  const filteredUsuarios = useMemo(() => {
    const q = norm(search.trim());
    if (!q) return usuarios;
    return usuarios.filter(
      (u) =>
        hasText(norm(u.username ?? ""), q) ||
        hasText(norm(u.nombre ?? ""), q) ||
        hasText(norm(u.apellido ?? ""), q) ||
        hasText(norm(u.email ?? ""), q) ||
        hasText(norm(u.run ?? ""), q),
    );
  }, [usuarios, search]);

  return {
    usuarios,
    roles,
    editandoId,
    form,
    modal,
    copiado,
    search,
    setSearch,
    phoneAccessModal,
    vis,
    colVisible,
    toggleCol,
    resetCols,
    showPicker,
    setShowPicker,
    pickerRef,
    filteredUsuarios,
    handleEdit,
    handleCancel,
    handleChange,
    handleGuardar,
    handleAgregar,
    accionResetPassword,
    accionReset2FA,
    accionDesbloquear,
    accionRegenerarInvitacion,
    accionCancelarPreregistro,
    copiarToken,
    cerrarTokenModal,
    abrirPhoneAccess,
    cerrarPhoneAccess,
    actualizarPhoneAccess,
    agregarPhoneAccess,
    quitarPhoneAccess,
    guardarPhoneAccess,
  };
}
