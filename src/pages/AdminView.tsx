import React, { useEffect, useState, useRef, useCallback, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { DocumentInfo, Employee } from '../types';
import { Trash2, Save, FileText, Users, Plus, Download, Award, Eye, CheckCircle2, RotateCcw, ChevronDown, ChevronRight, MessageCircle, Check, Pencil, Search, Bell } from 'lucide-react';
import { generateSimulacroPDF } from '../utils/generateSimulacroPDF';
import { generateBatchConstanciasPDF } from '../utils/generateBatchConstanciasPDF';
import { generateConstanciaPDF } from '../utils/generateConstanciaPDF';
import { generateConstitutivaPDF } from '../utils/generateConstitutivaPDF';
import { generateCartaResponsivaPDF } from '../utils/generateCartaResponsivaPDF';
import { generateCaratulasPDF } from '../utils/generateCaratulasPDF';
import { generateOrganigrama } from '../utils/generateOrganigrama';
import { sortEmployees } from '../utils/employees';
import { preloadTemplates } from '../utils/imageCache';
import { generatePdfName } from '../utils/pdfNameGenerator';
import SwipeableRow from '../components/SwipeableRow';
import AdminLoginForm from '../components/AdminLoginForm';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from '../utils/supabaseClient';
import {
  clearAdminSession,
  installAdminFetchInterceptor,
  verifyAdminSessionWithServer
} from '../utils/adminAuth';
import { CONSTANCIA_TYPES, CONSTANCIA_PDF_PREFIX } from '../utils/constanciaConstants';
import useSWR from 'swr';

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
};

// Nuevos componentes extraidos (Cargados perezosamente / Lazy loading)
const SideMenu = lazy(() => import('../components/admin/SideMenu'));

const QuoteHistoryDrawer = lazy(() => import('../components/admin/QuoteHistoryDrawer'));
const ConstanciasHistoryDrawer = lazy(() => import('../components/admin/ConstanciasHistoryDrawer'));
const PdfPreviewModal = lazy(() => import('../components/admin/PdfPreviewModal'));
const CartaResponsivaView = lazy(() => import('../components/admin/CartaResponsivaView'));
const ManualConstanciaModal = lazy(() => import('../components/admin/ManualConstanciaModal'));
const ManualDC3Modal = lazy(() => import('../components/admin/ManualDC3Modal'));
const ManualOrganigramaModal = lazy(() => import('../components/admin/ManualOrganigramaModal'));
const ManualCaratulasModal = lazy(() => import('../components/admin/ManualCaratulasModal'));
const ActaBlankModal = lazy(() => import('../components/admin/ActaBlankModal'));
const QuoteModal = lazy(() => import('../components/QuoteModal'));
const GeoRiesgosModal = lazy(() => import('../components/admin/GeoRiesgosModal'));
const ManualIncendioModal = lazy(() => import('../components/admin/ManualIncendioModal'));
const ManualRiesgosModal = lazy(() => import('../components/admin/ManualRiesgosModal'));
const CroquisRiesgosModal = lazy(() => import('../components/admin/CroquisRiesgosModal'));
const CroquisSeñaleticaModal = lazy(() => import('../components/admin/CroquisSeñaleticaModal'));
const ManualCalendarioModal = lazy(() => import('../components/admin/ManualCalendarioModal'));
const PIPCModal = lazy(() => import('../components/admin/PIPCModal'));
const BankPIPCModal = lazy(() => import('../components/admin/BankPIPCModal'));
import { generateDC3PDF } from '../utils/generateDC3PDF';
import { generateCalendarioPDF } from '../utils/generateCalendarioPDF';
import { Menu } from 'lucide-react';
import { APP_VERSION } from '../utils/version';
import {
  checkPushSubscriptionStatus,
  ensurePushSubscriptionSync,
  subscribeUserToPush
} from '../utils/webPush';

installAdminFetchInterceptor();

export default function AdminView() {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [pushEnabled, setPushEnabled] = useState(false);

  useEffect(() => {
    preloadTemplates([
      '/constancia_vacia.png',
      '/constancia_vacia_tulum.png',
      '/constancia_evacuacion.png',
      '/constancia_extintores.png',
      '/constancia_primeros_auxilios.png',
      '/constancia_primeros_auxilios_p.png',
    ]);
    localStorage.removeItem('pdfHistory');
  }, []);

  useEffect(() => {
    let active = true;
    const checkUser = async () => {
      const ok = await verifyAdminSessionWithServer();
      if (active) {
        setIsAuthenticated(ok);
        setAuthLoading(false);
        if (ok) {
          // Precargar en segundo plano la lista ligera (~1-3 KB) de PIPC bancarios y el chunk del modal
          import('../utils/bankBranchStore').then((m) => m.prefetchBankBranchesList()).catch(() => {});
          import('../components/admin/BankPIPCModal').catch(() => {});
        }
      }
    };

    checkUser();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, _session) => {
      checkUser();
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const [activeTab, setActiveTab] = useState<'documents'>('documents');
  const { data: documentsData, mutate: mutateDocuments, isLoading: loadingDocs } = useSWR(
    isAuthenticated ? '/api/documents' : null,
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      onSuccess: (data) => {
        if (Array.isArray(data) && data.length > 0) {
          setSelectedDocId(currentId => currentId || data[0].id);
        }
      }
    }
  );
  const documents: DocumentInfo[] = Array.isArray(documentsData) ? documentsData : [];
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const editSectionRef = useRef<HTMLDivElement>(null);

  // States for Modals/Drawers
  const [showQuickModal, setShowQuickModal] = useState(false);
  const [showDC3Modal, setShowDC3Modal] = useState(false);
  const [showOrganigramaModal, setShowOrganigramaModal] = useState(false);
  const [showCaratulasModal, setShowCaratulasModal] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const { data: quotesData, mutate: mutateQuotes } = useSWR(isAuthenticated ? '/api/quotes' : null, fetcher);
  const quotes: any[] = Array.isArray(quotesData) ? quotesData : [];
  const [quoteSearchTerm, setQuoteSearchTerm] = useState('');
  const [quoteToEdit, setQuoteToEdit] = useState<any | null>(null);
  const [showQuoteDrawer, setShowQuoteDrawer] = useState(false);
  const [showSideMenu, setShowSideMenu] = useState(false);
  const [showDoneSection, setShowDoneSection] = useState(false);
  const [showRecycleBin, setShowRecycleBin] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [showConstanciasDrawer, setShowConstanciasDrawer] = useState(false);
  const [showCartaResponsiva, setShowCartaResponsiva] = useState(false);
  const [showActaBlankModal, setShowActaBlankModal] = useState(false);
  const [showGeoRiesgosModal, setShowGeoRiesgosModal] = useState(false);
  const [showIncendioModal, setShowIncendioModal] = useState(false);
  const [showRiesgosModal, setShowRiesgosModal] = useState(false);
  const [showCroquisRiesgosModal, setShowCroquisRiesgosModal] = useState(false);
  const [showCroquisSeñaleticaModal, setShowCroquisSeñaleticaModal] = useState(false);
  const [showCalendarioModal, setShowCalendarioModal] = useState(false);
  const [showPIPCModal, setShowPIPCModal] = useState(false);
  const [showBankPIPCModal, setShowBankPIPCModal] = useState(false);
  const [turnosSimulacro, setTurnosSimulacro] = useState<'M' | 'MV' | 'MVN'>('MV');
  const [editingEmpId, setEditingEmpId] = useState<number | null>(null);
  const [editingEmpName, setEditingEmpName] = useState('');

  // PDF Preview State
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState('');
  const [previewName, setPreviewName] = useState('');
  const [docSearchTerm, setDocSearchTerm] = useState('');




  useEffect(() => {
    if (showQuickModal || showDC3Modal || showOrganigramaModal || showCaratulasModal || showQuoteDrawer || showSideMenu || showCartaResponsiva || previewUrl || showGeoRiesgosModal || showIncendioModal || showRiesgosModal || showCroquisRiesgosModal || showCroquisSeñaleticaModal || showBankPIPCModal) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [showQuickModal, showDC3Modal, showOrganigramaModal, showCaratulasModal, showQuoteDrawer, showSideMenu, showCartaResponsiva, previewUrl, showGeoRiesgosModal, showIncendioModal, showRiesgosModal, showCroquisRiesgosModal, showCroquisSeñaleticaModal, showBankPIPCModal]);






  useEffect(() => {
    if (isAuthenticated) {
      window.scrollTo(0, 0);
      requestAnimationFrame(() => window.scrollTo(0, 0));
      setTimeout(() => window.scrollTo(0, 0), 100);
      checkPushSubscriptionStatus().then((active) => {
        setPushEnabled(active);
        if (active) ensurePushSubscriptionSync();
      });
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (selectedDocId) fetchEmployees(selectedDocId);
    else setEmployees([]);
  }, [selectedDocId]);



  const fetchEmployees = async (docId: number) => {
    try {
      const res = await fetch(`/api/documents/${docId}/employees`);
      const data = await res.json();
      if (res.ok && Array.isArray(data)) setEmployees(data);
    } catch (error) {
      console.error('Error fetching employees:', error);
    }
  };

  const handleSaveDocInfo = async () => {
    const docInfo = documents.find(d => d.id === selectedDocId);
    if (!docInfo || !selectedDocId) return;
    setIsSaving(true);
    await fetch(`/api/documents/${selectedDocId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        commercial_name: docInfo.commercial_name,
        company_name: (docInfo.company_name || '').toUpperCase(),
        date: docInfo.date,
        time_start: docInfo.time_start,
        time_end: docInfo.time_end,
        address: docInfo.address,
        is_active: docInfo.is_active,
        activity: docInfo.activity,
        usuarios: docInfo.usuarios,
        visitantes: docInfo.visitantes,
        sotanos: docInfo.sotanos,
        superiores: docInfo.superiores
      })
    });
    setIsSaving(false);
    mutateDocuments();
  };

  const handleCopyInstructions = async (doc: DocumentInfo) => {
    const code = doc.access_code || '';
    const text = `Buenas tardes. Para firmar el acta constitutiva de *${doc.commercial_name}*, por favor sigan estos pasos:\n\n1. Ingresen al siguiente enlace: https://seprisa.app\n2. En el apartado "Código de acceso", peguen este código: "${code}"\n3. Cuando se abra su acta, den clic en "Firmar y registrarse"\n4. Escriban su nombre, puesto y realicen su firma\n5. Finalmente, den clic en "Guardar firma"\n\nY listo, con eso quedará firmada.`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'absolute';
        ta.style.left = '-999999px';
        document.body.prepend(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopiedId(doc.id ?? null);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      Swal.fire({ icon: 'error', title: 'Error', text: 'No se pudo copiar el mensaje', timer: 2000 });
    }
  };

  const handleToggleDone = async (docId: number, currentActive: number) => {
    const newActive = currentActive === 1 ? 0 : 1;
    mutateDocuments((prev: DocumentInfo[] = []) => 
      prev.map(d => d.id === docId ? { ...d, is_active: newActive } : d),
      { revalidate: false }
    );
    await fetch(`/api/documents/${docId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: newActive })
    });
    mutateDocuments();
  };

  const handleRestoreDocument = async (docId: number) => {
    mutateDocuments((prev: DocumentInfo[] = []) => 
      prev.map(d => d.id === docId ? { ...d, is_active: 0, deleted_at: null } : d),
      { revalidate: false }
    );
    await fetch(`/api/documents/${docId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: 0 }) // Restaurar a Terminadas
    });
    mutateDocuments();
  };

  const promptCaratulaColor = async (): Promise<[number, number, number] | null> => {
    const { isConfirmed, value: colorStr } = await Swal.fire({
      title: 'Color del Marco',
      html: `
        <p class="text-sm text-gray-600 mb-4">Selecciona el color para el marco de las carátulas:</p>
        <div class="flex flex-col gap-2 text-left">
          <label class="flex items-center gap-3 p-2 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
            <input type="radio" name="caratula-color" value="31,73,125" checked class="w-4 h-4 text-purple-600">
            <div class="w-6 h-6 rounded-md shadow-sm border border-gray-200" style="background-color: rgb(31,73,125)"></div>
            <span class="font-medium text-gray-800">Azul (Seprisa)</span>
          </label>
          <label class="flex items-center gap-3 p-2 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
            <input type="radio" name="caratula-color" value="114,47,55">
            <div class="w-6 h-6 rounded-md shadow-sm border border-gray-200" style="background-color: rgb(114,47,55)"></div>
            <span class="font-medium text-gray-800">Vino</span>
          </label>
          <label class="flex items-center gap-3 p-2 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
            <input type="radio" name="caratula-color" value="200,0,0">
            <div class="w-6 h-6 rounded-md shadow-sm border border-gray-200" style="background-color: rgb(200,0,0)"></div>
            <span class="font-medium text-gray-800">Rojo</span>
          </label>
          <label class="flex items-center gap-3 p-2 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
            <input type="radio" name="caratula-color" value="249,115,22">
            <div class="w-6 h-6 rounded-md shadow-sm border border-gray-200" style="background-color: rgb(249,115,22)"></div>
            <span class="font-medium text-gray-800">Naranja</span>
          </label>
          <label class="flex items-center gap-3 p-2 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
            <input type="radio" name="caratula-color" value="0,100,0">
            <div class="w-6 h-6 rounded-md shadow-sm border border-gray-200" style="background-color: rgb(0,100,0)"></div>
            <span class="font-medium text-gray-800">Verde Oscuro</span>
          </label>
          <label class="flex items-center gap-3 p-2 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
            <input type="radio" name="caratula-color" value="218,165,32">
            <div class="w-6 h-6 rounded-md shadow-sm border border-gray-200" style="background-color: rgb(218,165,32)"></div>
            <span class="font-medium text-gray-800">Amarillo / Dorado</span>
          </label>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Continuar',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        const selected = document.querySelector('input[name="caratula-color"]:checked') as HTMLInputElement;
        return selected ? selected.value : '31,73,125';
      }
    });
    
    if (!isConfirmed || !colorStr) return null;
    const [r, g, b] = colorStr.split(',').map(Number);
    return [r, g, b];
  };

  const handleCreateDocument = async () => {
    Swal.fire({
      title: 'Creando nueva empresa',
      text: 'Por favor espera un momento...',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });

    const { data: result, error } = await (async () => {
      try {
        const res = await fetch('/api/documents', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            commercial_name: 'NUEVA EMPRESA',
            company_name: 'NUEVA RAZÓN SOCIAL',
            date: 'Fecha',
            time_start: '12:00',
            time_end: '13:20',
            address: '',
            is_active: 1
          })
        });
        const data = await res.json();
        return { data, error: !res.ok ? data.error : null };
      } catch (err: any) { return { data: null, error: err.message }; }
    })();

    Swal.close();

    if (error) {
      Swal.fire({
        icon: 'error',
        title: 'Error al crear',
        text: error || 'Ocurrió un error al crear la empresa.',
        confirmButtonColor: '#722F37'
      });
    } else if (result) {
      mutateDocuments((prevDocs: DocumentInfo[] = []) => [result, ...prevDocs], { revalidate: false });
      setSelectedDocId(result.id);
    }
  };

  const handleRegenerateCode = async () => {
    if (!selectedDocId) return;
    try {
      const res = await fetch(`/api/documents/${selectedDocId}/regenerate-code`, { method: 'PATCH' });
      const data = await res.json();
      if (res.ok && data.access_code) {
        mutateDocuments((docs: DocumentInfo[] = []) => docs.map(d => d.id === selectedDocId ? { ...d, access_code: data.access_code } : d), { revalidate: false });
      }
    } catch (err) {
      console.error('Error regenerating code:', err);
    }
  };

  const handleDeleteDocument = async (id: number) => {
    const doc = documents.find(d => d.id === id);
    const isDeleted = doc?.is_active === -1;
    
    const result = await Swal.fire({
      title: isDeleted ? '¿Eliminar permanentemente?' : '¿Mover a papelera?',
      text: isDeleted 
        ? `Se eliminará "${doc?.commercial_name || 'este documento'}" y todos sus datos. Esta acción NO se puede deshacer.`
        : `"${doc?.commercial_name || 'Este documento'}" se moverá a la papelera por 15 días antes de eliminarse.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: isDeleted ? 'Sí, eliminar permanentemente' : 'Sí, enviar a papelera',
      cancelButtonText: 'Cancelar'
    });
    
    if (!result.isConfirmed) return;
    
    mutateDocuments((prev: DocumentInfo[] = []) => {
      if (isDeleted) return prev.filter(d => d.id !== id);
      return prev.map(d => d.id === id ? { ...d, is_active: -1, deleted_at: new Date().toISOString() } : d);
    }, { revalidate: false });

    const endpoint = `/api/documents/${id}${isDeleted ? '?permanent=true' : ''}`;
    await fetch(endpoint, { method: 'DELETE' });
    
    if (selectedDocId === id && isDeleted) setSelectedDocId(null);
    mutateDocuments();
  };

  const handleDeleteQuote = async (id: string) => {
    const result = await Swal.fire({
      title: '¿Estás seguro?',
      text: "La cotización se eliminará del historial. Esta acción no se puede deshacer.",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    });

    if (result.isConfirmed) {
      mutateQuotes((prev: any[] = []) => prev.filter(q => q.id !== id), { revalidate: false });
      await fetch(`/api/quotes/${id}`, { method: 'DELETE' });
      mutateQuotes();
      Swal.fire('Eliminado', 'La cotización ha sido eliminada del historial.', 'success');
    }
  };

  const handleSaveEmpName = (id: number) => {
    const trimmed = editingEmpName.trim();
    setEditingEmpId(null);
    if (!trimmed) return;
    fetch(`/api/employees/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: trimmed }) })
      .then(() => { if (selectedDocId) fetchEmployees(selectedDocId); });
  };

  const handleDeleteEmployee = async (id: number) => {
    const emp = employees.find(e => e.id === id);
    const result = await Swal.fire({
      title: '¿Eliminar firma?',
      text: `Se eliminará la firma de "${emp?.name || 'este empleado'}". Esta acción no se puede deshacer.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    });
    if (!result.isConfirmed) return;
    await fetch(`/api/employees/${id}`, { method: 'DELETE' });
    if (selectedDocId) fetchEmployees(selectedDocId);
  };

  const updateSelectedDoc = (field: keyof DocumentInfo, value: any) => {
    mutateDocuments((docs: DocumentInfo[] = []) => docs.map(d => d.id === selectedDocId ? { ...d, [field]: value } : d), { revalidate: false });
  };

  const handleUppercaseChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: keyof DocumentInfo
  ) => {
    const input = e.target;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    updateSelectedDoc(field, e.target.value.toUpperCase());
    requestAnimationFrame(() => { input.setSelectionRange(start, end); });
  };

  const docInfo = documents.find(d => d.id === selectedDocId);

  const runWithLoading = async (task: () => Promise<any>, message: string = 'Generando el documento...') => {
    Swal.fire({
      title: 'Generando PDF',
      text: message,
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });
    try {
      await task();
      Swal.close();
    } catch (err: any) {
      console.error(err);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: err.message || 'Ocurrió un error al generar el PDF.',
        confirmButtonColor: '#722F37'
      });
    }
  };

  const handleDownloadPDF = async () => {
    if (!docInfo) return;
    await runWithLoading(async () => {
      await generateConstitutivaPDF(docInfo, employees);
    }, 'Preparando Acta Constitutiva...');
  };

  const handlePreview = async (generator: () => Promise<string | void>, type: string, name: string) => {
    Swal.fire({
      title: 'Generando Vista Previa',
      text: 'Preparando el visualizador de PDF...',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });
    try {
      const url = await generator();
      Swal.close();
      if (url) {
        setPreviewUrl(url);
        setPreviewType(type);
        setPreviewName(name);
      }
    } catch (err: any) {
      console.error(err);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: err.message || 'Ocurrió un error al generar la vista previa.',
        confirmButtonColor: '#722F37'
      });
    }
  };

  if (authLoading) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4"><div className="w-8 h-8 border-4 border-blue-900 border-t-transparent rounded-full animate-spin" /></div>;
  }
  if (!isAuthenticated) return <AdminLoginForm onLogin={() => setIsAuthenticated(true)} />;

  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50 flex items-center justify-center p-4"><div className="w-8 h-8 border-4 border-blue-900 border-t-transparent rounded-full animate-spin" /></div>}>
      <div
        className="min-h-screen bg-gray-100 dark:bg-gray-900 pb-8 px-4 sm:px-6 lg:px-8 font-sans transition-colors"
        style={{ paddingTop: 'max(2rem, env(safe-area-inset-top))' }}
      >
      <SideMenu
        isOpen={showSideMenu}
        onClose={() => setShowSideMenu(false)}
        quotesCount={quotes.length}
        onOpenQuoteHistory={() => { setShowQuoteDrawer(true); }}
        onOpenNewQuote={() => { setShowQuoteModal(true); }}
        onOpenManualConstancia={() => { setShowQuickModal(true); }}
        onOpenManualDC3={() => { setShowDC3Modal(true); }}
        onOpenOrganigrama={() => { setShowOrganigramaModal(true); }}
        onOpenCaratulas={() => { setShowCaratulasModal(true); }}
        onOpenCartaResponsiva={() => { setShowCartaResponsiva(true); }}
        onOpenConstanciasHistory={() => setShowConstanciasDrawer(true)}
        onOpenActaBlank={() => setShowActaBlankModal(true)}
        onOpenGeoRiesgos={() => setShowGeoRiesgosModal(true)}
        onOpenIncendio={() => setShowIncendioModal(true)}
        onOpenRiesgos={() => setShowRiesgosModal(true)}
        onOpenCroquisRiesgos={() => setShowCroquisRiesgosModal(true)}
        onOpenCroquisSeñaletica={() => setShowCroquisSeñaleticaModal(true)}
        onOpenCalendario={() => setShowCalendarioModal(true)}
        onOpenBankPIPC={() => setShowBankPIPCModal(true)}
        onOpenOSRS={() => navigate('/osrs')}
        onLogout={async () => {
          clearAdminSession();
          await supabase.auth.signOut();
          setIsAuthenticated(false);
        }}
        onNavigateHome={() => {
          Swal.fire({
            title: '¿Salir del panel?',
            text: 'Vas a ir a la pantalla de inicio. Tu sesión se mantendrá activa.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, ir al inicio',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#1e3a8a',
            cancelButtonColor: '#6b7280',
          }).then(result => {
            if (result.isConfirmed) window.location.href = '/';
          });
        }}
      />

      <div className="max-w-5xl mx-auto space-y-8">
        <div className="sticky top-2 z-30 flex justify-between items-center bg-white/95 dark:bg-gray-800/95 backdrop-blur-md px-4 py-3 rounded-lg shadow-md border border-gray-200/50 dark:border-gray-700/50 transition-colors">
          <button
            onClick={() => setShowSideMenu(true)}
            className="flex items-center gap-2 text-gray-700 dark:text-gray-200 hover:text-gray-900 dark:hover:text-white font-semibold transition-colors"
          >
            <Menu className="w-6 h-6" />
            <span className="text-lg font-bold text-blue-900 dark:text-blue-300">Panel Admin</span>
          </button>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={async () => {
                const res = await subscribeUserToPush(false);
                if (res.success) {
                  setPushEnabled(true);
                  Swal.fire({
                    icon: 'success',
                    title: 'Alertas activadas',
                    text: 'Recibirás notificaciones push en este dispositivo cuando alguien firme un acta.',
                    timer: 2200,
                    showConfirmButton: false,
                    toast: true,
                    position: 'top-end'
                  });
                } else {
                  Swal.fire({
                    icon: 'warning',
                    title: 'No se pudieron activar alertas',
                    text: res.error || 'Verifica los permisos de notificación. En iPhone debes abrir la app desde el ícono en Pantalla de Inicio.',
                    confirmButtonColor: '#1e3a8a'
                  });
                }
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 font-bold rounded-lg border text-xs md:text-sm transition-all ${
                pushEnabled
                  ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600'
              }`}
              title={pushEnabled ? 'Alertas Push activas en este dispositivo' : 'Activar alertas Push al firmar un acta'}
            >
              <Bell className="w-4 h-4" />
              <span className="hidden sm:inline">{pushEnabled ? 'Alertas ON' : 'Alertas'}</span>
            </button>
            <button
              onClick={() => navigate('/osrs')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 font-bold rounded-lg border border-amber-500/30 text-xs md:text-sm transition-all"
              title="Abrir OSRS Timers"
            >
              <span>🗡️</span> OSRS Timers
            </button>
            <span className="text-sm font-medium text-gray-400">{APP_VERSION}</span>
          </div>
        </div>



        {activeTab === 'documents' && (<>
        <div className="bg-white dark:bg-gray-800 shadow-md rounded-lg overflow-hidden transition-colors">
          <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-800">
            <h2 className="text-xl font-extrabold flex items-center gap-2 text-blue-900 dark:text-blue-300 tracking-tight">
              <FileText className="w-6 h-6 text-blue-600" />
              Actas Constitutivas
            </h2>
            <button
              onClick={handleCreateDocument}
              className="flex items-center gap-2 bg-red-600 text-white px-5 py-2 rounded-md hover:bg-red-700 transition-colors font-bold shadow-md min-h-[44px]"
            >
              <Plus className="w-5 h-5" />
              <span className="hidden sm:inline">Nueva Acta</span>
              <span className="inline sm:hidden">Nueva</span>
            </button>
          </div>

          <div className="p-4 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
            <div className="relative">
              <Search className="w-5 h-5 absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar acta por nombre comercial..."
                value={docSearchTerm}
                onChange={(e) => setDocSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-blue-500 focus:border-blue-500 bg-gray-50 dark:bg-gray-700 dark:text-white"
              />
            </div>
          </div>

          <div className="p-0 bg-gray-50 dark:bg-gray-900" style={{ maxHeight: '600px', overflowY: 'auto' }}>
            {/* ── Pendientes ── */}
            <div className="flex flex-col gap-2 p-2 sm:p-4">
              <AnimatePresence>
                {documents.filter(d => d.is_active === 1 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).map(doc => (
                  <motion.div
                    key={doc.id}
                    initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                    animate={{ opacity: 1, height: 'auto', marginBottom: 8 }}
                    exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    <SwipeableRow onDelete={() => handleDeleteDocument(doc.id)} onClick={() => { setSelectedDocId(doc.id); setTimeout(() => { editSectionRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' }); }, 150); }}>
                      <div className={`flex flex-col p-4 rounded-xl border cursor-pointer transition-all shadow-sm ${selectedDocId === doc.id ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-400 ring-1 ring-blue-400' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-blue-300 hover:shadow-md'}`}>
                        <div className="flex justify-between items-start mb-3">
                          <span className="font-extrabold text-blue-900 dark:text-blue-300 text-lg leading-tight pr-2">{doc.commercial_name}</span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={(e) => { e.stopPropagation(); handleToggleDone(doc.id, doc.is_active); }}
                              className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 px-2.5 py-1.5 rounded-lg transition-colors"
                              title="Marcar como terminada"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Terminada</span>
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); handleDeleteDocument(doc.id); }}
                              className="hidden sm:flex text-gray-400 hover:text-red-600 p-2 rounded-full hover:bg-red-50 transition-colors"
                              title="Eliminar Acta"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                          <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700 px-3 py-1.5 rounded-lg border border-gray-100 dark:border-gray-600 self-start sm:self-auto">
                            <span className="text-gray-500 dark:text-gray-400 text-xs uppercase font-bold tracking-wider">Acceso:</span>
                            <span className="font-mono text-blue-700 dark:text-blue-400 font-bold tracking-widest text-sm">{doc.access_code || 'N/A'}</span>
                            {doc.access_code && (
                              <button
                                onClick={e => { e.stopPropagation(); handleCopyInstructions(doc); }}
                                title="Copiar instrucciones para WhatsApp"
                                className="ml-1 p-1 rounded-md transition-colors text-gray-400 hover:text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30"
                              >
                                {copiedId === doc.id
                                  ? <Check className="w-3.5 h-3.5 text-green-500" />
                                  : <MessageCircle className="w-3.5 h-3.5" />
                                }
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-gray-400 font-medium">Fecha:</span>
                            <span className="font-medium text-gray-700 dark:text-gray-300">{doc.date}</span>
                          </div>
                        </div>
                        <span className="block sm:hidden text-xs text-red-500 mt-3 font-medium opacity-70">← Desliza para eliminar</span>
                      </div>
                    </SwipeableRow>
                  </motion.div>
                ))}
              </AnimatePresence>
              {loadingDocs ? (
                <div className="px-6 py-12 text-center bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm mt-2">
                  <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                  <p className="text-gray-500 font-medium">Cargando actas...</p>
                </div>
              ) : documents.filter(d => d.is_active === 1 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).length === 0 && (
                <div className="px-6 py-12 text-center bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm mt-2">
                  <FileText className="w-12 h-12 text-blue-200 mx-auto mb-3" />
                  <p className="text-gray-500 font-medium">No hay actas pendientes.</p>
                  <p className="text-sm text-gray-400 mt-1">Crea una nueva acta para comenzar.</p>
                </div>
              )}
            </div>

            {/* ── Terminadas (colapsable) ── */}
            {documents.filter(d => d.is_active === 0 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).length > 0 && (
              <div className="px-2 sm:px-4 pb-4">
                <button
                  onClick={() => setShowDoneSection(v => !v)}
                  className="w-full flex items-center gap-2 px-4 py-2.5 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 rounded-xl transition-colors text-sm font-bold text-gray-600 dark:text-gray-300"
                >
                  {showDoneSection ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  Terminadas
                  <span className="ml-auto bg-gray-400 dark:bg-gray-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                    {documents.filter(d => d.is_active === 0 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).length}
                  </span>
                </button>
                <AnimatePresence>
                  {showDoneSection && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden"
                    >
                      <div className="flex flex-col gap-2 mt-2">
                        {documents.filter(d => d.is_active === 0 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).map(doc => (
                          <SwipeableRow key={doc.id} onDelete={() => handleDeleteDocument(doc.id)} onClick={() => { setSelectedDocId(doc.id); setTimeout(() => { editSectionRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' }); }, 150); }}>
                            <div className={`flex flex-col p-4 rounded-xl border cursor-pointer transition-all shadow-sm opacity-60 ${selectedDocId === doc.id ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-400 ring-1 ring-blue-400 opacity-100' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700'}`}>
                              <div className="flex justify-between items-start mb-2">
                                <span className="font-bold text-gray-600 dark:text-gray-400 text-base leading-tight pr-2 line-through decoration-gray-400">{doc.commercial_name}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleToggleDone(doc.id, doc.is_active); }}
                                    className="flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1.5 rounded-lg transition-colors"
                                    title="Reactivar acta"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Reactivar</span>
                                  </button>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); handleDeleteDocument(doc.id); }}
                                    className="hidden sm:flex text-gray-400 hover:text-red-600 p-2 rounded-full hover:bg-red-50 transition-colors"
                                    title="Eliminar Acta"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 text-xs text-gray-400">
                                <span className="font-mono">{doc.access_code || 'N/A'}</span>
                                <span>·</span>
                                <span>{doc.date}</span>
                              </div>
                            </div>
                          </SwipeableRow>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* ── Papelera (colapsable) ── */}
            {documents.filter(d => d.is_active === -1 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).length > 0 && (
              <div className="px-2 sm:px-4 pb-4">
                <button
                  onClick={() => setShowRecycleBin(v => !v)}
                  className="w-full flex items-center gap-2 px-4 py-2.5 bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 rounded-xl transition-colors text-sm font-bold text-red-600 dark:text-red-400"
                >
                  {showRecycleBin ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  Papelera (Eliminadas)
                  <span className="ml-auto bg-red-200 dark:bg-red-800 text-red-700 dark:text-red-300 text-xs font-bold px-2 py-0.5 rounded-full">
                    {documents.filter(d => d.is_active === -1 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).length}
                  </span>
                </button>
                <AnimatePresence>
                  {showRecycleBin && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.25 }}
                      className="overflow-hidden"
                    >
                      <div className="flex flex-col gap-2 mt-2">
                        {documents.filter(d => d.is_active === -1 && (d.commercial_name || '').toLowerCase().includes(docSearchTerm.toLowerCase())).map(doc => {
                          const deletedDate = new Date(doc.deleted_at || Date.now());
                          const expiryDate = new Date(deletedDate.getTime() + 15 * 24 * 60 * 60 * 1000);
                          const daysLeft = Math.ceil((expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
                          
                          return (
                          <div key={doc.id} className="flex flex-col p-4 rounded-xl border border-red-200 dark:border-red-800 bg-red-50/50 dark:bg-red-900/20 shadow-sm opacity-75">
                            <div className="flex justify-between items-start mb-2">
                              <span className="font-bold text-red-700 dark:text-red-400 text-base leading-tight pr-2 line-through decoration-red-400">{doc.commercial_name}</span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleRestoreDocument(doc.id); }}
                                  className="flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-50 hover:bg-green-100 border border-green-200 px-2.5 py-1.5 rounded-lg transition-colors"
                                  title="Restaurar acta"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Restaurar</span>
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleDeleteDocument(doc.id); }}
                                  className="flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-100 hover:bg-red-200 border border-red-300 px-2.5 py-1.5 rounded-lg transition-colors"
                                  title="Eliminar Permanente"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-red-500/80">
                              <span className="font-mono">{doc.access_code || 'N/A'}</span>
                              <span>·</span>
                              <span>Se elimina en {Math.max(0, daysLeft)} {daysLeft === 1 ? 'día' : 'días'}</span>
                            </div>
                          </div>
                        )})}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

        {docInfo && (
          <>
            <div ref={editSectionRef} className="bg-white dark:bg-gray-800 shadow-md rounded-lg overflow-hidden transition-colors">
              <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-blue-50 dark:bg-gray-800">
                <h2 className="text-xl font-bold flex items-center gap-2 text-blue-900 dark:text-blue-300">
                  <FileText className="w-6 h-6" />
                  Editar Información del Acta Seleccionada
                </h2>
                <button
                  type="button"
                  onClick={handleSaveDocInfo}
                  disabled={isSaving}
                  className="flex items-center justify-center gap-2 bg-blue-900 text-white px-6 py-2 rounded-md font-bold hover:bg-blue-800 transition-colors shadow-md disabled:opacity-50 min-h-[44px] touch-manipulation cursor-pointer"
                >
                  <Save className="w-5 h-5" />
                  {isSaving ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nombre Comercial</label>
                  <input
                    type="text"
                    value={docInfo.commercial_name}
                    onFocus={(e) => {
                      if (e.target.value.toUpperCase() === 'NUEVA EMPRESA') {
                        updateSelectedDoc('commercial_name', '');
                      }
                    }}
                    onBlur={(e) => {
                      if (e.target.value.trim() === '') {
                        updateSelectedDoc('commercial_name', 'NUEVA EMPRESA');
                      }
                    }}
                    onChange={(e) => handleUppercaseChange(e, 'commercial_name')}
                    className={`w-full border border-gray-300 dark:border-gray-600 rounded-md p-2 focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700 dark:text-white ${docInfo.commercial_name === 'NUEVA EMPRESA' ? 'text-gray-400/70 font-medium' : ''}`}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Código de Acceso (Solo Lectura)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      readOnly
                      value={docInfo.access_code || 'No asignado'}
                      className="w-full border border-gray-200 bg-gray-50 rounded-md p-2 text-gray-600 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (docInfo.access_code) {
                          try {
                            if (navigator.clipboard && window.isSecureContext) {
                              await navigator.clipboard.writeText(docInfo.access_code);
                            } else {
                              const textArea = document.createElement("textarea");
                              textArea.value = docInfo.access_code;
                              textArea.style.position = "absolute";
                              textArea.style.left = "-999999px";
                              document.body.prepend(textArea);
                              textArea.select();
                              document.execCommand('copy');
                              textArea.remove();
                            }
                            Swal.fire({
                              icon: 'success',
                              title: '¡Copiado!',
                              text: 'Código copiado al portapapeles',
                              timer: 2000,
                              showConfirmButton: false
                            });
                          } catch (err) {
                            Swal.fire({
                              icon: 'error',
                              title: 'Error',
                              text: 'No se pudo copiar el código',
                              timer: 2000
                            });
                          }
                        }
                      }}
                      className="bg-gray-200 hover:bg-gray-300 px-4 py-2 rounded-md transition-colors text-sm font-bold whitespace-nowrap min-h-[44px] flex items-center touch-manipulation cursor-pointer"
                    >
                      Copiar
                    </button>
                    <button
                      type="button"
                      onClick={handleRegenerateCode}
                      className="bg-blue-100 hover:bg-blue-200 text-blue-800 px-4 py-2 rounded-md transition-colors text-sm font-bold whitespace-nowrap min-h-[44px] flex items-center touch-manipulation cursor-pointer"
                    >
                      Regenerar
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Razón Social</label>
                  <input
                    type="text"
                    value={docInfo.company_name}
                    onFocus={(e) => {
                      if (e.target.value.toUpperCase() === 'NUEVA RAZÓN SOCIAL') {
                        updateSelectedDoc('company_name', '');
                      }
                    }}
                    onBlur={(e) => {
                      if (e.target.value.trim() === '') {
                        updateSelectedDoc('company_name', 'NUEVA RAZÓN SOCIAL');
                      }
                    }}
                    onChange={(e) => updateSelectedDoc('company_name', e.target.value)}
                    className={`w-full border border-gray-300 rounded-md p-2 focus:ring-blue-500 focus:border-blue-500 uppercase ${docInfo.company_name === 'NUEVA RAZÓN SOCIAL' ? 'text-gray-400/70 font-medium' : ''}`}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
                  <input
                    key={`date-${selectedDocId}`}
                    type="date"
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const [y, m, d] = val.split('-');
                      const meses = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
                      const formatted = `${parseInt(d)} DE ${meses[parseInt(m) - 1]} DEL ${y}`;
                      updateSelectedDoc('date', formatted);
                    }}
                    className="w-full border border-gray-300 rounded-md p-2 focus:ring-blue-500 focus:border-blue-500 mb-1"
                  />
                  <div className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-md px-3 py-1.5 font-medium">
                    {docInfo.date || 'Sin fecha seleccionada'}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Hora Inicio</label>
                    <input
                      type="text"
                      value={docInfo.time_start}
                      onChange={(e) => updateSelectedDoc('time_start', e.target.value)}
                      className="w-full border border-gray-300 rounded-md p-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="Ej. 12:00"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Hora Fin</label>
                    <input
                      type="text"
                      value={docInfo.time_end}
                      onChange={(e) => updateSelectedDoc('time_end', e.target.value)}
                      className="w-full border border-gray-300 rounded-md p-2 focus:ring-blue-500 focus:border-blue-500"
                      placeholder="Ej. 13:00"
                    />
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Dirección del Inmueble y Ciudad</label>
                  <div className="flex flex-col md:flex-row gap-4 mb-2">
                     <label className="flex items-center gap-2 text-sm text-gray-700">
                       <input
                         type="radio"
                         name="city_selector"
                         checked={((docInfo.address || '').split(/\s*\|\s*/)[1] || 'PLAYA DEL CARMEN') === 'PLAYA DEL CARMEN'}
                         onChange={async () => {
                           const newAddr = (docInfo.address || '').split(/\s*\|\s*/)[0] + ' | PLAYA DEL CARMEN';
                           updateSelectedDoc('address', newAddr);
                           if (selectedDocId) await fetch(`/api/documents/${selectedDocId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: newAddr }) });
                         }}
                         className="text-blue-600 focus:ring-blue-500"
                       /> Playa del Carmen
                     </label>
                     <label className="flex items-center gap-2 text-sm text-gray-700">
                       <input
                         type="radio"
                         name="city_selector"
                         checked={((docInfo.address || '').split(/\s*\|\s*/)[1]) === 'TULUM'}
                         onChange={async () => {
                           const newAddr = (docInfo.address || '').split(/\s*\|\s*/)[0] + ' | TULUM';
                           updateSelectedDoc('address', newAddr);
                           if (selectedDocId) await fetch(`/api/documents/${selectedDocId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: newAddr }) });
                         }}
                         className="text-blue-600 focus:ring-blue-500"
                       /> Tulum
                     </label>
                     <label className="flex items-center gap-2 text-sm text-gray-700">
                       <input
                         type="radio"
                         name="city_selector"
                         checked={((docInfo.address || '').split(/\s*\|\s*/)[1]) === 'CANCUN'}
                         onChange={async () => {
                           const newAddr = (docInfo.address || '').split(/\s*\|\s*/)[0] + ' | CANCUN';
                           updateSelectedDoc('address', newAddr);
                           if (selectedDocId) await fetch(`/api/documents/${selectedDocId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: newAddr }) });
                         }}
                         className="text-blue-600 focus:ring-blue-500"
                       /> Cancún
                     </label>
                  </div>
                  <textarea
                     key={`addr-${selectedDocId}`}
                     rows={2}
                     defaultValue={(docInfo.address || '').split(/\s*\|\s*/)[0]}
                     onChange={(e) => {
                        const currentCity = (docInfo.address || '').split(/\s*\|\s*/)[1] || 'PLAYA DEL CARMEN';
                        updateSelectedDoc('address', e.target.value.toUpperCase() + ' | ' + currentCity);
                     }}
                     className="w-full border border-gray-300 rounded-t-md p-2 focus:ring-blue-500 focus:border-blue-500 uppercase"
                     placeholder="Ej. Calle 6 bis entre 25 y 30, Col. Centro"
                  />
                  <div className="w-full bg-gray-100 border border-t-0 border-gray-300 rounded-b-md px-3 py-2 text-sm font-semibold text-gray-700 select-none">
                    {((docInfo.address || '').split(/\s*\|\s*/)[0] ? ", " : "") + 
                    (() => {
                      const city = (docInfo.address || '').split(/\s*\|\s*/)[1] || 'PLAYA DEL CARMEN';
                      if (city === 'TULUM') return "TULUM, QUINTANA ROO, MÉXICO.";
                      if (city === 'CANCUN') return "CANCÚN, QUINTANA ROO, MÉXICO.";
                      return "PLAYA DEL CARMEN, QUINTANA ROO, MÉXICO.";
                    })()}
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Giro o actividad productiva principal</label>
                  <input
                    type="text"
                    value={docInfo.activity || ''}
                    onChange={(e) => handleUppercaseChange(e, 'activity')}
                    className="w-full border border-gray-300 rounded-md p-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Ej. HOTEL U HOSPEDAJE TEMPORAL"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-gray-800 shadow-md rounded-lg overflow-hidden transition-colors">
              <div className="p-6 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-xl font-bold flex items-center gap-2 text-gray-800 dark:text-gray-200">
                    <Users className="w-6 h-6" />
                    Firmas Registradas
                    <span className="text-sm font-normal text-gray-500">({employees.length} en total)</span>
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-md border border-gray-200 shadow-sm">
                    <label className="text-sm font-medium text-gray-700 whitespace-nowrap">Usuarios:</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={docInfo.usuarios || ''}
                      onChange={(e) => updateSelectedDoc('usuarios', parseInt(e.target.value.replace(/\\D/g, '')) || 0)}
                      className="w-12 border-none bg-transparent p-0 text-center focus:ring-0 text-gray-900 font-semibold"
                    />
                  </div>
                  <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-md border border-gray-200 shadow-sm">
                    <label className="text-sm font-medium text-gray-700 whitespace-nowrap">Visitantes:</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={docInfo.visitantes || ''}
                      onChange={(e) => updateSelectedDoc('visitantes', parseInt(e.target.value.replace(/\\D/g, '')) || 0)}
                      className="w-12 border-none bg-transparent p-0 text-center focus:ring-0 text-gray-900 font-semibold"
                    />
                  </div>
                  <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-md border border-gray-200 shadow-sm">
                    <label className="text-sm font-medium text-gray-700 whitespace-nowrap">Sótanos:</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={docInfo.sotanos || ''}
                      onChange={(e) => updateSelectedDoc('sotanos', parseInt(e.target.value.replace(/\\D/g, '')) || 0)}
                      className="w-12 border-none bg-transparent p-0 text-center focus:ring-0 text-gray-900 font-semibold"
                    />
                  </div>
                  <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-md border border-gray-200 shadow-sm">
                    <label className="text-sm font-medium text-gray-700 whitespace-nowrap">Superiores:</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder="0"
                      value={docInfo.superiores || ''}
                      onChange={(e) => updateSelectedDoc('superiores', parseInt(e.target.value.replace(/\\D/g, '')) || 0)}
                      className="w-12 border-none bg-transparent p-0 text-center focus:ring-0 text-gray-900 font-semibold"
                    />
                  </div>
                  <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-md px-2 py-1.5 shadow-sm">
                    <span className="text-sm font-medium text-gray-700 whitespace-nowrap mr-1">Turnos:</span>
                    {(['M', 'MV', 'MVN'] as const).map(t => (
                      <button
                        key={t}
                        onClick={() => setTurnosSimulacro(t)}
                        className={`px-2 py-0.5 rounded text-xs font-bold transition-colors ${turnosSimulacro === t ? 'bg-[#1f497d] text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                      >
                        {t === 'M' ? 'Mat.' : t === 'MV' ? 'Mat.+Ves.' : 'Mat.+Ves.+Noc.'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <div className="flex-1 sm:flex-none flex items-center">
                    <button
                      onClick={async () => { 
                        if (docInfo) { 
                          const isTulum = (docInfo.address || '').split(/\s*\|\s*/)[1] === 'TULUM'; 
                          const tmpl = isTulum ? '/constancia_vacia_tulum.png' : '/constancia_vacia.png'; 
                          await runWithLoading(async () => {
                            await generateBatchConstanciasPDF(docInfo, employees, tmpl); 
                          }, 'Generando constancias en lote...');
                        } 
                      }}
                      disabled={employees.length === 0}
                      className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 text-white px-3 py-1.5 text-sm rounded-l-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm font-bold min-h-[38px]"
                      title="Descargar Todas las Constancias"
                    >
                      <Award className="w-4 h-4" />
                      <span className="whitespace-nowrap">Constancias (Lote)</span>
                    </button>
                    <button
                      onClick={() => { if (docInfo) { const isTulum = (docInfo.address || '').split(/\s*\|\s*/)[1] === 'TULUM'; const tmpl = isTulum ? '/constancia_vacia_tulum.png' : '/constancia_vacia.png'; handlePreview(() => generateBatchConstanciasPDF(docInfo, employees, tmpl, true), 'Constancias (Lote)', generatePdfName('CONSTANCIAS', docInfo.commercial_name, docInfo.date)); } }}
                      disabled={employees.length === 0}
                      className="flex items-center justify-center bg-blue-500 text-white px-2 py-1.5 rounded-r-md hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[38px]"
                      title="Vista Previa"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 sm:flex-none flex items-center">
                    <button
                      onClick={async () => { 
                        if (docInfo) { 
                          await runWithLoading(async () => {
                            await generateSimulacroPDF(docInfo, employees, false, turnosSimulacro); 
                          }, 'Generando Cédula de Simulacro...');
                        } 
                      }}
                      className="flex-1 flex items-center justify-center gap-1.5 bg-[#1f497d] text-white px-3 py-1.5 text-sm rounded-l-md hover:bg-[#15345a] transition-colors shadow-sm font-bold min-h-[38px]"
                      title="Descargar Cédula de Evaluación de Simulacro"
                    >
                      <Download className="w-4 h-4" />
                      <span className="whitespace-nowrap">Cédula Simulacro</span>
                    </button>
                    <button
                      onClick={() => { if (docInfo) handlePreview(() => generateSimulacroPDF(docInfo, employees, true, turnosSimulacro), 'Cédula Simulacro', generatePdfName('CÉDULA SIMULACRO', docInfo.commercial_name, docInfo.date)); }}
                      className="flex items-center justify-center bg-[#2b5b9e] text-white px-2 py-1.5 rounded-r-md hover:bg-[#1f497d] transition-colors min-h-[38px]"
                      title="Vista Previa"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 sm:flex-none flex items-center">
                    <button
                      onClick={handleDownloadPDF}
                      className="flex-1 flex items-center justify-center gap-1.5 bg-[#722F37] text-white px-3 py-1.5 text-sm rounded-l-md hover:bg-[#5c252c] transition-colors shadow-md font-bold min-h-[38px]"
                      title="Descargar Acta Constitutiva"
                    >
                      <Download className="w-4 h-4" />
                      <span className="whitespace-nowrap">Acta Constitutiva</span>
                    </button>
                    <button
                      onClick={() => { if (docInfo) handlePreview(() => generateConstitutivaPDF(docInfo, employees, true), 'Acta Constitutiva', generatePdfName('ACTA CONSTITUTIVA', docInfo.commercial_name, docInfo.date)); }}
                      className="flex items-center justify-center bg-[#8B3A44] text-white px-2 py-1.5 rounded-r-md hover:bg-[#722F37] transition-colors min-h-[38px]"
                      title="Vista Previa"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 sm:flex-none flex items-center">
                    <button
                      onClick={async () => { 
                        if (docInfo) { 
                          const color = await promptCaratulaColor();
                          if (color) {
                            await runWithLoading(async () => {
                              await generateCaratulasPDF(docInfo, false, color); 
                            }, 'Generando Carátulas de Anexos...');
                          }
                        } 
                      }}
                      className="flex-1 flex items-center justify-center gap-1.5 bg-purple-600 text-white px-3 py-1.5 text-sm rounded-l-md hover:bg-purple-700 transition-colors shadow-md font-bold min-h-[38px]"
                      title="Descargar Carátulas"
                    >
                      <Download className="w-4 h-4" />
                      <span className="whitespace-nowrap">Carátulas</span>
                    </button>
                    <button
                      onClick={async () => { 
                        if (docInfo) { 
                          const color = await promptCaratulaColor();
                          if (color) handlePreview(() => generateCaratulasPDF(docInfo, true, color), 'Carátulas', generatePdfName('CARATULAS', docInfo.commercial_name, docInfo.date)); 
                        } 
                      }}
                      className="flex items-center justify-center bg-purple-500 text-white px-2 py-1.5 rounded-r-md hover:bg-purple-600 transition-colors min-h-[38px]"
                      title="Vista Previa"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    onClick={() => { if (docInfo) handlePreview(() => generateOrganigrama(docInfo, employees, true), 'Organigrama', generatePdfName('ORGANIGRAMA', docInfo.commercial_name, docInfo.date)); }}
                    disabled={employees.length === 0}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-teal-700 text-white px-3 py-1.5 text-sm rounded-md hover:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md font-bold min-h-[38px]"
                    title="Vista Previa Organigrama"
                  >
                    <Eye className="w-4 h-4" />
                    <span className="whitespace-nowrap">Organigrama</span>
                  </button>
                  <button
                    onClick={() => { if (docInfo) setShowPIPCModal(true); }}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-amber-700 text-white px-3.5 py-1.5 text-sm rounded-md hover:bg-amber-800 transition-colors shadow-md font-bold min-h-[38px]"
                    title="Armar y Descargar Programa Interno de Protección Civil (PIPC 2026)"
                  >
                    <FileText className="w-4 h-4" />
                    <span className="whitespace-nowrap">PIPC 2026</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                      <th className="border-b border-gray-200 p-3 text-left">ID</th>
                      <th className="border-b border-gray-200 p-3 text-left">Nombre</th>
                      <th className="border-b border-gray-200 p-3 text-left">Puesto</th>
                      <th className="border-b border-gray-200 p-3 text-left">Brigada</th>
                      <th className="border-b border-gray-200 p-3 text-center">Firma</th>
                      <th className="border-b border-gray-200 p-3 text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortEmployees(employees).map((emp, index) => (
                      <tr key={emp.id} className="hover:bg-gray-50 dark:hover:bg-gray-700 border-b border-gray-100 dark:border-gray-700 select-none">
                        <td className="p-3 text-gray-500">#{index + 1}</td>
                        <td className="p-3 font-medium uppercase dark:text-gray-200">
                          {editingEmpId === emp.id ? (
                            <input
                              autoFocus
                              value={editingEmpName}
                              onChange={e => setEditingEmpName(e.target.value.toUpperCase())}
                              onBlur={() => handleSaveEmpName(emp.id)}
                              onKeyDown={e => { if (e.key === 'Enter') handleSaveEmpName(emp.id); if (e.key === 'Escape') setEditingEmpId(null); }}
                              className="border border-blue-400 rounded px-2 py-0.5 text-sm w-full focus:outline-none focus:ring-1 focus:ring-blue-500"
                              style={{ fontSize: '16px' }}
                            />
                          ) : (
                            <span className="flex items-center gap-1 group">
                              <span
                                className="select-text cursor-text"
                                onCopy={(e) => {
                                  e.preventDefault();
                                  const sel = window.getSelection();
                                  if (sel) e.clipboardData.setData('text/plain', sel.toString());
                                }}
                              >{emp.name}</span>
                              <button
                                onClick={() => { setEditingEmpId(emp.id); setEditingEmpName(emp.name); }}
                                className="opacity-0 group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100 text-gray-400 hover:text-blue-500 active:text-blue-500 transition-opacity p-0.5 rounded touch-manipulation"
                                title="Editar nombre"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          )}
                        </td>
                        <td className="p-3 uppercase dark:text-gray-300">{emp.role}</td>
                        <td className="p-3 uppercase dark:text-gray-300">{emp.brigade}</td>
                        <td className="p-3 text-center h-16">
                          <img src={emp.signature} alt="Firma" className="h-10 mx-auto object-contain mix-blend-multiply" />
                        </td>
                        <td className="p-3 text-center flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={async (e) => { e.stopPropagation(); if (docInfo) { await generateConstanciaPDF(docInfo, emp); } }}
                            className="text-indigo-500 hover:text-indigo-700 p-2 rounded-full hover:bg-indigo-50 transition-colors touch-manipulation cursor-pointer"
                            title="Descargar Constancia"
                          >
                            <Award className="w-5 h-5" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleDeleteEmployee(emp.id); }}
                            className="text-red-500 hover:text-red-700 p-2 rounded-full hover:bg-red-50 transition-colors"
                            title="Eliminar Firma"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {employees.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-gray-500 italic">
                          Aún no hay firmas registradas en esta acta.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
        </>)}
      </div>

      <QuoteModal
        isOpen={showQuoteModal}
        onClose={() => { setShowQuoteModal(false); setQuoteToEdit(null); }}
        quoteToEdit={quoteToEdit}
        onQuoteSaved={() => mutateQuotes()}
      />

      <QuoteHistoryDrawer
        isOpen={showQuoteDrawer}
        onClose={() => setShowQuoteDrawer(false)}
        quotes={quotes}
        searchTerm={quoteSearchTerm}
        onSearchChange={setQuoteSearchTerm}
        onEditQuote={(q) => { setQuoteToEdit(q); setShowQuoteModal(true); setShowQuoteDrawer(false); }}
        onDeleteQuote={handleDeleteQuote}
        onNewQuote={() => { setPreviewUrl(null); setPreviewType(''); setPreviewName(''); setShowQuoteDrawer(false); setShowQuoteModal(true); }}
      />

      <CartaResponsivaView
        isOpen={showCartaResponsiva}
        onClose={() => setShowCartaResponsiva(false)}
        documents={documents}
        onPreviewManualPDF={(url, name) => { setPreviewUrl(url); setPreviewName(name); setPreviewType('Carta Responsiva'); }}
        onGeneratePDF={async (docId, fecha, fvu, dictamenGas, locacion) => {
           const doc = documents.find(d => d.id === docId);
           if (!doc) return;
           const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
           let fechaFormateada = doc.date || '';
           if (fecha === 'UNKNOWN') {
             fechaFormateada = '___________________________';
           } else if (fecha) {
             const [yr, mo, dy] = fecha.split('-').map(Number);
             fechaFormateada = `${dy} DE ${meses[mo - 1]} DE ${yr}`;
           }
           await generateCartaResponsivaPDF({
             nombreComercial: doc.commercial_name || '',
             razonSocial: doc.company_name || '',
             direccion: doc.address || '',
             giroComercial: doc.activity || '',
             fecha: fechaFormateada,
             fvu: fvu,
             dictamenGas: dictamenGas,
             locacion: locacion,
           });
        }}
        onPreviewPDF={async (docId, fecha, fvu, dictamenGas, locacion) => {
           const doc = documents.find(d => d.id === docId);
           if (!doc) return;
           const meses = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
           let fechaFormateada = doc.date || '';
           if (fecha === 'UNKNOWN') {
             fechaFormateada = '___________________________';
           } else if (fecha) {
             const [yr, mo, dy] = fecha.split('-').map(Number);
             fechaFormateada = `${dy} DE ${meses[mo - 1]} DE ${yr}`;
           }
           await handlePreview(() => generateCartaResponsivaPDF({
             nombreComercial: doc.commercial_name || '',
             razonSocial: doc.company_name || '',
             direccion: doc.address || '',
             giroComercial: doc.activity || '',
             fecha: fechaFormateada,
             fvu: fvu,
             dictamenGas: dictamenGas,
             locacion: locacion,
           }, true), 'Carta Responsiva', `CARTA RESPONSIVA - ${(doc.commercial_name || '').toUpperCase()} - ${fechaFormateada}`.replace(/[\\/\\\\?%*:|"<>]/g, '-'));
        }}
      />

      <ManualConstanciaModal
        isOpen={showQuickModal}
        onClose={() => setShowQuickModal(false)}
        documents={documents}
        onGenerate={async (qd) => {
           const names = qd.employeeNames.filter((n: string) => n.trim() !== '');
           const fakeDocInfo = {
             id: undefined, commercial_name: qd.commercial_name.toUpperCase(), company_name: '',
             date: qd.date, time_start: '', time_end: '', address: qd.address.toUpperCase(), is_active: 1
           };
           const selectedType = CONSTANCIA_TYPES.find(t => t.id === qd.constanciaType);
           const templateImage = selectedType?.image || '/constancia_vacia.png';
           const prefix = CONSTANCIA_PDF_PREFIX[qd.constanciaType] || 'CONSTANCIA';
           const fileDate = qd.dateISO || fakeDocInfo.date;

           if (names.length === 1) {
             const fakeEmployee = { id: 0, document_id: 0, name: names[0].toUpperCase(), role: '', brigade: '', signature: '' };
             await generateConstanciaPDF(fakeDocInfo, fakeEmployee as any, templateImage, false, prefix, fileDate);
           } else {
             const fakeEmployees = names.map((name: string, i: number) => ({ id: i, document_id: 0, name: name.toUpperCase(), role: '', brigade: '', signature: '' }));
             await generateBatchConstanciasPDF(fakeDocInfo, fakeEmployees as any, templateImage, false, prefix, fileDate);
           }
        }}
        onPreview={async (qd) => {
           const names = qd.employeeNames.filter((n: string) => n.trim() !== '');
           const fakeDocInfo = {
             id: undefined, commercial_name: qd.commercial_name.toUpperCase(), company_name: '',
             date: qd.date, time_start: '', time_end: '', address: qd.address.toUpperCase(), is_active: 1
           };
           const selectedType = CONSTANCIA_TYPES.find(t => t.id === qd.constanciaType);
           const templateImage = selectedType?.image || '/constancia_vacia.png';
           const prefix = CONSTANCIA_PDF_PREFIX[qd.constanciaType] || 'CONSTANCIA';
           const fileDate = qd.dateISO || fakeDocInfo.date;
           if (names.length === 1) {
             const fakeEmp = { id: 0, document_id: 0, name: names[0].toUpperCase(), role: '', brigade: '', signature: '' };
             await handlePreview(() => generateConstanciaPDF(fakeDocInfo, fakeEmp as any, templateImage, true, prefix, fileDate), 'Constancia', generatePdfName(prefix, qd.commercial_name, fileDate));
           } else {
             const fakeEmps = names.map((name: string, i: number) => ({ id: i, document_id: 0, name: name.toUpperCase(), role: '', brigade: '', signature: '' }));
             await handlePreview(() => generateBatchConstanciasPDF(fakeDocInfo, fakeEmps as any, templateImage, true, prefix, fileDate), 'Constancias (Lote)', generatePdfName(prefix, qd.commercial_name, fileDate));
           }
        }}
      />

      <ManualDC3Modal
        isOpen={showDC3Modal}
        onClose={() => setShowDC3Modal(false)}
        documents={documents}
        onGenerate={async (dc3Data) => {
          await generateDC3PDF(dc3Data, false);
        }}
        onPreview={async (dc3Data) => {
          const firstEmp = dc3Data.employees?.[0]?.nombreCompleto || 'CONSOLIDADO';
          const name = `DC-3 - ${dc3Data.customFileName || firstEmp}`.toUpperCase();
          await handlePreview(() => generateDC3PDF(dc3Data, true), 'DC-3 STPS', name);
        }}
      />

      <ManualOrganigramaModal
        isOpen={showOrganigramaModal}
        onClose={() => setShowOrganigramaModal(false)}
        onPreview={(url, name) => { setPreviewUrl(url); setPreviewName(name); setPreviewType('Organigrama'); }}
      />

      <ManualCaratulasModal
        isOpen={showCaratulasModal}
        onClose={() => setShowCaratulasModal(false)}
        onPreview={(url, name) => { setPreviewUrl(url); setPreviewName(name); setPreviewType('Carátulas'); }}
        documents={documents}
      />

      <ConstanciasHistoryDrawer
        isOpen={showConstanciasDrawer}
        onClose={() => setShowConstanciasDrawer(false)}
        documents={documents}
      />

      <ActaBlankModal
        isOpen={showActaBlankModal}
        onClose={() => setShowActaBlankModal(false)}
        documents={documents}
        onPreview={(url, name) => { setPreviewUrl(url); setPreviewName(name); setPreviewType('Acta para Firmar'); }}
      />

      <GeoRiesgosModal
        isOpen={showGeoRiesgosModal}
        onClose={() => setShowGeoRiesgosModal(false)}
        onOpenCroquis={() => {
          setShowGeoRiesgosModal(false);
          setShowCroquisRiesgosModal(true);
        }}
      />

      <CroquisRiesgosModal
        isOpen={showCroquisRiesgosModal}
        onClose={() => setShowCroquisRiesgosModal(false)}
      />

      <CroquisSeñaleticaModal
        isOpen={showCroquisSeñaleticaModal}
        onClose={() => setShowCroquisSeñaleticaModal(false)}
      />

      <ManualIncendioModal
        isOpen={showIncendioModal}
        onClose={() => setShowIncendioModal(false)}
        documents={documents}
        onPreview={(url, name) => { setPreviewUrl(url); setPreviewName(name); setPreviewType('Análisis de Incendio'); }}
      />

      <ManualRiesgosModal
        isOpen={showRiesgosModal}
        onClose={() => setShowRiesgosModal(false)}
        documents={documents}
        onPreview={(url, name) => { setPreviewUrl(url); setPreviewName(name); setPreviewType('Análisis de Riesgo'); }}
      />

      <ManualCalendarioModal
        isOpen={showCalendarioModal}
        onClose={() => setShowCalendarioModal(false)}
        document={docInfo}
        onGenerate={async (data) => {
          await generateCalendarioPDF(data, false);
        }}
        onPreview={async (data) => {
          await handlePreview(() => generateCalendarioPDF(data, true), 'Calendario de Actividades', generatePdfName('CALENDARIO', data.commercialName, data.year));
        }}
      />

      <PIPCModal
        isOpen={showPIPCModal}
        onClose={() => setShowPIPCModal(false)}
        docInfo={docInfo}
        employees={employees}
        onPreview={(url, name) => {
          setPreviewUrl(url);
          setPreviewName(name);
          setPreviewType('PIPC 2026');
        }}
      />

      <BankPIPCModal
        isOpen={showBankPIPCModal}
        onClose={() => setShowBankPIPCModal(false)}
        docInfo={docInfo}
        employees={employees}
        onPreview={(url, name) => {
          setPreviewUrl(url);
          setPreviewName(name);
          setPreviewType('PIPC Bancario');
        }}
      />

      <PdfPreviewModal
        previewUrl={previewUrl}
        previewName={previewName}
        previewType={previewType}
        selectedDocId={selectedDocId}
        onClose={() => {
          setPreviewUrl(null);
          setPreviewType('');
          setPreviewName('');
        }}
      />
      </div>
    </Suspense>
  );
}
