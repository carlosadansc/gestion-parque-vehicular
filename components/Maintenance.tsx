
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MaintenanceRecord, Vehicle, AppSetting, MaintenanceType, Supplier } from '../types';
import { SortableTh, useSortableData } from '../utils/tableSort';
import { formatDate, formatDateTime, getLocalDateInputValue, getLocalDateTimeInputValue, toDateInputValue, toDateTimeLocalInputValue } from '../utils/dateTime';

interface MaintenanceProps {
  records: MaintenanceRecord[];
  vehicles: Vehicle[];
  searchQuery?: string;
  maintenanceTypes?: MaintenanceType[];
  suppliers?: Supplier[];
  settings?: AppSetting[];
  onAddRecord: (record: Omit<MaintenanceRecord, 'id'>) => Promise<void>;
  onUpdateRecord: (record: MaintenanceRecord) => Promise<void>;
  onSync: () => void;
}

interface MaintenanceReportFilters {
  vehicleLabel: string;
  providerLabel: string;
  statusLabel: string;
  startDate: string;
  endDate: string;
  searchQuery: string;
}

const MAINTENANCE_FORM_STEPS = [
  {
    label: 'Servicio',
    title: 'Datos del servicio',
    description: 'Identifica el vehículo y describe el trabajo que necesita.',
    icon: 'directions_car'
  },
  {
    label: 'Taller',
    title: 'Ingreso al taller',
    description: 'Asigna el proveedor y registra el estado y las fechas de atención.',
    icon: 'build'
  },
  {
    label: 'Costos',
    title: 'Cotización y cierre',
    description: 'Captura el presupuesto. Agrega factura y pago cuando el servicio termine.',
    icon: 'request_quote'
  }
] as const;

const normalizeDateKey = (value: unknown): string => {
  return toDateInputValue(value);
};

const getMaintenanceDateKeys = (record: MaintenanceRecord): string[] => {
  return [record.date, record.entryDate, record.exitDate, record.estimatedDeliveryDate]
    .map(normalizeDateKey)
    .filter(Boolean);
};

const normalizePaymentMethodValue = (value: unknown): '' | 'transferencia' | 'efectivo' => {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.startsWith('transf')) return 'transferencia';
  if (raw === 'efectivo' || raw === 'cash') return 'efectivo';
  return '';
};

interface SearchableDropdownOption {
  value: string;
  label: string;
}

interface SearchableDropdownProps {
  id: string;
  label: string;
  value: string;
  options: SearchableDropdownOption[];
  placeholder: string;
  helperText?: string;
  disabled: boolean;
  compact?: boolean;
  hideLabel?: boolean;
  required?: boolean;
  clearValueOnSearch?: boolean;
  showHelperText?: boolean;
  listboxClassName?: string;
  onValueChange: (value: string) => void;
}

const SearchableDropdown: React.FC<SearchableDropdownProps> = ({
  id,
  label,
  value,
  options,
  placeholder,
  helperText = '',
  disabled,
  compact = false,
  hideLabel = false,
  required = true,
  clearValueOnSearch = true,
  showHelperText = true,
  listboxClassName = '',
  onValueChange
}) => {
  const selectedOption = options.find(option => option.value === value);
  const [searchValue, setSearchValue] = useState(selectedOption?.label || '');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (!isOpen) setSearchValue(selectedOption?.label || '');
  }, [isOpen, selectedOption?.label, value]);

  const normalizedSearch = searchValue.trim().toLocaleLowerCase('es');
  const filteredOptions = options.filter(option => option.label.toLocaleLowerCase('es').includes(normalizedSearch));
  const listboxId = `${id}-options`;
  const helpId = `${id}-help`;

  const selectOption = (option: SearchableDropdownOption) => {
    setSearchValue(option.label);
    onValueChange(option.value);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex(index => filteredOptions.length === 0 ? -1 : Math.min(index + 1, filteredOptions.length - 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex(index => filteredOptions.length === 0
        ? -1
        : index <= 0 ? filteredOptions.length - 1 : index - 1);
      return;
    }
    if (event.key === 'Enter' && isOpen && filteredOptions.length > 0) {
      event.preventDefault();
      const optionIndex = activeIndex < 0 ? 0 : Math.min(activeIndex, filteredOptions.length - 1);
      selectOption(filteredOptions[optionIndex]);
      return;
    }
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      setIsOpen(false);
      setSearchValue(selectedOption?.label || '');
      setActiveIndex(-1);
    }
  };

  return (
    <div className={compact ? 'relative w-full min-w-0' : 'space-y-2'}>
      <label
        htmlFor={id}
        className={hideLabel
          ? 'sr-only'
          : 'text-[10px] font-black text-text-muted uppercase tracking-widest ml-1'}
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          disabled={disabled}
          autoComplete="off"
          role="combobox"
          aria-required={required}
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={isOpen && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
          aria-describedby={showHelperText ? helpId : undefined}
          aria-invalid={required && Boolean(searchValue.trim() && !value)}
          className={compact
            ? 'w-full bg-surface border border-border rounded-md pl-3 pr-10 py-2 text-xs font-bold text-text outline-none focus:bg-surface focus:border-primary transition-all'
            : 'w-full bg-surface-subtle border border-border rounded-md pl-4 pr-12 py-3 text-sm font-bold text-text outline-none focus:bg-surface focus:border-primary transition-all'}
          placeholder={placeholder}
          value={searchValue}
          onFocus={() => {
            setSearchValue('');
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onClick={() => setIsOpen(true)}
          onBlur={() => {
            setIsOpen(false);
            setSearchValue(selectedOption?.label || '');
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          onChange={event => {
            setSearchValue(event.target.value);
            if (clearValueOnSearch) onValueChange('');
            setIsOpen(true);
            setActiveIndex(-1);
          }}
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={isOpen ? `Cerrar lista de ${label.toLocaleLowerCase('es')}` : `Mostrar opciones de ${label.toLocaleLowerCase('es')}`}
          aria-controls={listboxId}
          aria-expanded={isOpen}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-text-muted hover:text-text disabled:opacity-50"
          onMouseDown={event => event.preventDefault()}
          onClick={() => {
            if (isOpen) {
              setIsOpen(false);
              setSearchValue(selectedOption?.label || '');
            } else {
              setSearchValue('');
              setIsOpen(true);
              setActiveIndex(-1);
            }
          }}
        >
          <span className="material-symbols-outlined" aria-hidden="true">{isOpen ? 'expand_less' : 'expand_more'}</span>
        </button>
      </div>
      <div
        id={listboxId}
        role="listbox"
        aria-label={`${label}: opciones disponibles`}
        hidden={!isOpen}
        className={`max-h-52 overflow-y-auto rounded-md border border-border bg-surface text-text shadow-md ${listboxClassName}`}
      >
        {filteredOptions.length > 0 ? filteredOptions.map((option, index) => (
          <button
            id={`${id}-option-${index}`}
            key={option.value}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={value === option.value}
            className={`flex min-h-11 w-full items-center justify-between gap-3 border-b border-border px-4 py-3 text-left text-sm font-bold text-text transition-colors last:border-b-0 hover:bg-surface-subtle focus-visible:bg-surface-subtle ${
              value === option.value ? 'bg-primary/10 text-primary' : activeIndex === index ? 'bg-surface-subtle' : ''
            }`}
            onMouseDown={event => event.preventDefault()}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => selectOption(option)}
          >
            <span>{option.label}</span>
            {value === option.value && <span className="material-symbols-outlined text-primary" aria-hidden="true">check</span>}
          </button>
        )) : (
          <p role="status" className="bg-surface-subtle px-4 py-3 text-xs font-semibold text-text-muted">
            {options.length > 0 ? 'No se encontraron opciones.' : 'No hay opciones registradas.'}
          </p>
        )}
      </div>
      {showHelperText && <p id={helpId} className="text-[10px] font-semibold text-text-muted ml-1">{helperText}</p>}
      {required && searchValue.trim() && !value && (
        <p className="text-[10px] font-bold text-rose-600 ml-1">Selecciona una opción de la lista para continuar.</p>
      )}
    </div>
  );
};

const Maintenance: React.FC<MaintenanceProps> = ({ records = [], vehicles = [], searchQuery = '', maintenanceTypes = [], suppliers = [], settings = [], onAddRecord, onUpdateRecord }) => {
  const [showModal, setShowModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MaintenanceRecord | null>(null);
  const [formStep, setFormStep] = useState(1);
  const formRef = useRef<HTMLFormElement | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [filterVehicleId, setFilterVehicleId] = useState<string>('todos');
  const [filterProvider, setFilterProvider] = useState<string>('todos');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  
  // Print States
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<MaintenanceRecord | null>(null);
  const [reportRecords, setReportRecords] = useState<MaintenanceRecord[]>([]);
  const [reportFilters, setReportFilters] = useState<MaintenanceReportFilters | null>(null);
  const [formError, setFormError] = useState('');

  const settingsMap = useMemo(() => {
    const map: Record<string, string> = {};
    (settings || []).forEach(s => { map[s.key] = s.value; });
    return map;
  }, [settings]);

  const [formData, setFormData] = useState({
    date: getLocalDateInputValue(),
    vehicleId: '',
    serviceType: '',
    description: '',
    quoteNumber: '',
    quoteCost: '',
    paymentMethod: '',
    invoiceNumber: '',
    invoiceAmount: '',
    odometer: '',
    provider: '', // Nombre Comercial
    providerContact: '', // Encargado
    entryDate: getLocalDateTimeInputValue(),
    exitDate: '',
    estimatedDeliveryDate: '',
    internalDocumentNumber: '',
    status: 'scheduled' as any
  });

  const filteredRecords = useMemo(() => {
    return records
      .filter(r => {
        const matchesStatus = filterStatus === 'todos' || r.status === filterStatus;
        const matchesVehicle = filterVehicleId === 'todos' || r.vehicleId === filterVehicleId;
        const matchesProvider = filterProvider === 'todos' || String(r.provider || '').trim() === filterProvider;
        const vehicle = vehicles.find(item => item.id === r.vehicleId);
        const normalizedSearch = searchQuery.trim().toLocaleLowerCase('es');
        const searchableText = [
          r.consecutiveNumber,
          r.serviceType,
          r.description,
          r.provider,
          r.providerContact,
          r.quoteNumber,
          r.invoiceNumber,
          r.internalDocumentNumber,
          r.paymentMethod,
          r.status === 'scheduled' ? 'programado' :
            r.status === 'in-progress' ? 'en taller' :
              r.status === 'completed' ? 'completado' :
                r.status === 'cancelled' ? 'cancelado' : r.status,
          vehicle?.plate,
          vehicle?.brand,
          vehicle?.model
        ].map(value => String(value ?? '')).join(' ').toLocaleLowerCase('es');
        const matchesSearch = !normalizedSearch || searchableText.includes(normalizedSearch);
        const dateKeys = getMaintenanceDateKeys(r);
        const matchesDate =
          !filterStartDate && !filterEndDate
            ? true
            : dateKeys.some(dateKey => {
                const withinStart = !filterStartDate || dateKey >= filterStartDate;
                const withinEnd = !filterEndDate || dateKey <= filterEndDate;
                return withinStart && withinEnd;
              });
        return matchesStatus && matchesVehicle && matchesProvider && matchesSearch && matchesDate;
      });
  }, [records, vehicles, searchQuery, filterStatus, filterVehicleId, filterProvider, filterStartDate, filterEndDate]);

  const providerOptions = useMemo(() => {
    const providerSet = new Set<string>();
    suppliers.forEach(supplier => {
      const name = String(supplier.name || '').trim();
      if (name) providerSet.add(name);
    });
    records.forEach(record => {
      const provider = String(record.provider || '').trim();
      if (provider) providerSet.add(provider);
    });
    return Array.from(providerSet).sort((a, b) => a.localeCompare(b, 'es'));
  }, [records, suppliers]);

  const formProviderOptions = useMemo(() => {
    const providerSet = new Set<string>();
    suppliers.forEach(supplier => {
      const name = String(supplier.name || '').trim();
      if (name) providerSet.add(name);
    });
    const currentProvider = String(editingRecord?.provider || '').trim();
    if (currentProvider) providerSet.add(currentProvider);
    return Array.from(providerSet).sort((a, b) => a.localeCompare(b, 'es'));
  }, [editingRecord, suppliers]);

  const formProviderDropdownOptions = useMemo<SearchableDropdownOption[]>(() => (
    formProviderOptions.map(provider => ({ value: provider, label: provider }))
  ), [formProviderOptions]);

  const formServiceTypeDropdownOptions = useMemo<SearchableDropdownOption[]>(() => {
    const serviceTypes = new Set<string>();
    maintenanceTypes.forEach(type => {
      const name = String(type.name || '').trim();
      if (name) serviceTypes.add(name);
    });
    const currentServiceType = String(editingRecord?.serviceType || '').trim();
    if (currentServiceType) serviceTypes.add(currentServiceType);
    return Array.from(serviceTypes)
      .sort((a, b) => a.localeCompare(b, 'es'))
      .map(serviceType => ({ value: serviceType, label: serviceType }));
  }, [editingRecord, maintenanceTypes]);

  const vehicleDropdownOptions = useMemo<SearchableDropdownOption[]>(() => (
    vehicles.map(vehicle => ({
      value: vehicle.id,
      label: [vehicle.plate, vehicle.model].filter(Boolean).join(' · ') || 'Desconocido'
    }))
  ), [vehicles]);

  const filterVehicleDropdownOptions = useMemo<SearchableDropdownOption[]>(() => ([
    { value: 'todos', label: 'Todos los vehículos' },
    ...vehicleDropdownOptions
  ]), [vehicleDropdownOptions]);

  const filterProviderDropdownOptions = useMemo<SearchableDropdownOption[]>(() => ([
    { value: 'todos', label: 'Todos los proveedores' },
    ...providerOptions.map(provider => ({ value: provider, label: provider }))
  ]), [providerOptions]);

  const selectedFilterVehicle = useMemo(() => (
    filterVehicleId === 'todos' ? null : vehicles.find(vehicle => vehicle.id === filterVehicleId) || null
  ), [filterVehicleId, vehicles]);

  const selectedFilterVehicleLabel = selectedFilterVehicle
    ? selectedFilterVehicle.model
    : 'Todos los vehiculos';
  const selectedFilterProviderLabel = filterProvider === 'todos' ? 'Todos los proveedores' : filterProvider;

  type MaintenanceSortKey = 'service' | 'vehicle' | 'status' | 'quote' | 'invoice';
  const maintenanceSortAccessors = useMemo<Record<MaintenanceSortKey, (record: MaintenanceRecord) => unknown>>(() => ({
    service: record => `${record.date || ''} ${record.serviceType || ''} ${record.consecutiveNumber || ''}`,
    vehicle: record => {
      const vehicle = vehicles.find(v => v.id === record.vehicleId);
      return `${vehicle?.plate || ''} ${vehicle?.model || ''}`;
    },
    status: record => record.status,
    quote: record => record.quoteCost,
    invoice: record => record.invoiceAmount || 0
  }), [vehicles]);
  const {
    sortedItems: sortedRecords,
    sortConfig,
    requestSort
  } = useSortableData(filteredRecords, maintenanceSortAccessors, { key: 'service', direction: 'desc' });

  const stats = useMemo(() => {
    const billableRecords = filteredRecords.filter(r => r.status !== 'cancelled');
    const totalInvoiced = billableRecords.reduce((acc, curr) => acc + (Number(curr.invoiceAmount) || 0), 0);
    const totalQuoted = billableRecords.reduce((acc, curr) => acc + (Number(curr.quoteCost) || 0), 0);
    const inWorkshop = filteredRecords.filter(r => r.status === 'in-progress').length;
    const completed = filteredRecords.filter(r => r.status === 'completed').length;
    const cancelled = filteredRecords.filter(r => r.status === 'cancelled').length;
    return { totalInvoiced, totalQuoted, inWorkshop, completed, cancelled, balance: totalQuoted - totalInvoiced };
  }, [filteredRecords]);

  const reportTotals = useMemo(() => {
    const billableRecords = reportRecords.filter(item => item.status !== 'cancelled');
    const quoted = billableRecords.reduce((acc, item) => acc + (Number(item.quoteCost) || 0), 0);
    const invoiced = billableRecords.reduce((acc, item) => acc + (Number(item.invoiceAmount) || 0), 0);
    const cancelled = reportRecords.length - billableRecords.length;
    return { quoted, invoiced, cancelled, balance: quoted - invoiced };
  }, [reportRecords]);

  const reportDateRangeLabel = reportFilters
    ? reportFilters.startDate && reportFilters.endDate
      ? `${formatDate(reportFilters.startDate)} – ${formatDate(reportFilters.endDate)}`
      : reportFilters.startDate
        ? `Desde ${formatDate(reportFilters.startDate)}`
        : reportFilters.endDate
          ? `Hasta ${formatDate(reportFilters.endDate)}`
          : 'Todas las fechas'
    : 'Todas las fechas';

  const nextConsecutiveNumber = useMemo(() => {
    if (!records || records.length === 0) return 1;
    const maxNum = Math.max(...records.map(r => r.consecutiveNumber || 0));
    return maxNum + 1;
  }, [records]);

  const activeFormStep = MAINTENANCE_FORM_STEPS[formStep - 1] || MAINTENANCE_FORM_STEPS[0];

  const goToFormStep = (step: number) => {
    setFormError('');
    setFormStep(Math.max(1, Math.min(MAINTENANCE_FORM_STEPS.length, step)));
    formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showFormError = (message: string) => {
    setFormError(message);
    formRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getFormStepError = (step: number): string | null => {
    if (step === 1) {
      if (!formData.date.trim()) {
        return 'Selecciona la fecha en que se solicitó el servicio.';
      }
      if (!vehicleDropdownOptions.some(option => option.value === formData.vehicleId)) {
        return 'Selecciona un vehículo de la lista para registrar el mantenimiento.';
      }
      if (!formServiceTypeDropdownOptions.some(option => option.value === formData.serviceType)) {
        return 'Selecciona un tipo de servicio de la lista.';
      }
      const odometer = Number(formData.odometer);
      if (!formData.odometer.trim() || !Number.isFinite(odometer) || odometer < 0) {
        return 'Captura el kilometraje actual del vehículo en kilómetros.';
      }
      if (!formData.description.trim()) {
        return 'Agrega una descripción del servicio o problema para continuar.';
      }
    }

    if (step === 2) {
      if (!formData.provider || !formProviderOptions.includes(formData.provider)) {
        return 'Selecciona un proveedor existente en la lista.';
      }
      if (!formData.entryDate) {
        return 'Captura la fecha y hora de ingreso al taller.';
      }
    }

    return null;
  };

  const navigateToFormStep = (targetStep: number) => {
    const nextStep = Math.max(1, Math.min(MAINTENANCE_FORM_STEPS.length, targetStep));
    if (nextStep <= formStep) {
      goToFormStep(nextStep);
      return;
    }

    for (let step = 1; step < nextStep; step += 1) {
      const error = getFormStepError(step);
      if (error) {
        setFormStep(step);
        showFormError(error);
        return;
      }
    }

    goToFormStep(nextStep);
  };

  const handleContinue = () => {
    navigateToFormStep(formStep + 1);
  };

  const handleEdit = (record: MaintenanceRecord) => {
    setFormError('');
    setFormStep(1);
    setEditingRecord(record);
    setFormData({
      date: toDateInputValue(record.date, getLocalDateInputValue()),
      vehicleId: String(record.vehicleId ?? '').trim(),
      serviceType: String(record.serviceType ?? ''),
      description: String(record.description ?? ''),
      quoteNumber: String(record.quoteNumber ?? ''),
      quoteCost: record.quoteCost !== undefined && record.quoteCost !== null ? String(record.quoteCost) : '',
      paymentMethod: normalizePaymentMethodValue(record.paymentMethod),
      invoiceNumber: String(record.invoiceNumber ?? ''),
      invoiceAmount: record.invoiceAmount !== undefined && record.invoiceAmount !== null ? String(record.invoiceAmount) : '',
      odometer: record.odometer !== undefined && record.odometer !== null ? String(record.odometer) : '',
      provider: String(record.provider ?? '').trim(),
      providerContact: String(record.providerContact ?? ''),
      entryDate: toDateTimeLocalInputValue(record.entryDate, getLocalDateTimeInputValue()),
      exitDate: toDateInputValue(record.exitDate),
      estimatedDeliveryDate: toDateInputValue(record.estimatedDeliveryDate),
      internalDocumentNumber: String(record.internalDocumentNumber ?? ''),
      status: record.status || 'scheduled'
    });
    setShowModal(true);
  };

  const handlePrintRequest = (record: MaintenanceRecord) => {
    setSelectedRecord(record);
    setShowPrintPreview(true);
  };

  const handleOpenMaintenanceReport = () => {
    const vehicleLabel = selectedFilterVehicle
      ? [selectedFilterVehicle.model || selectedFilterVehicle.brand, selectedFilterVehicle.plate].filter(Boolean).join(' · ')
      : 'Todos los vehículos';

    setReportRecords([...sortedRecords]);
    setReportFilters({
      vehicleLabel,
      providerLabel: selectedFilterProviderLabel,
      statusLabel: filterStatus === 'todos' ? 'Todos los estados' : statusMap[filterStatus] || filterStatus,
      startDate: filterStartDate,
      endDate: filterEndDate,
      searchQuery: searchQuery.trim()
    });
    setShowReportModal(true);
  };

  const handleGenerateMaintenanceReport = () => {
    setShowReportModal(false);
    setShowReportPreview(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord && formStep < MAINTENANCE_FORM_STEPS.length) {
      handleContinue();
      return;
    }
    setFormError('');
    if (!formData.date.trim()) {
      showFormError('Selecciona la fecha en que se solicitó el servicio.');
      return;
    }
    if (!vehicleDropdownOptions.some(option => option.value === formData.vehicleId)) {
      showFormError('Selecciona un vehículo de la lista para registrar el mantenimiento.');
      return;
    }
    if (!formServiceTypeDropdownOptions.some(option => option.value === formData.serviceType)) {
      showFormError('Selecciona un tipo de servicio de la lista.');
      return;
    }
    if (!formData.description.trim()) {
      showFormError('Agrega una descripción del servicio o problema para continuar.');
      return;
    }
    if (!formData.provider || !formProviderOptions.includes(formData.provider)) {
      showFormError('Selecciona un proveedor existente en la lista.');
      return;
    }

    setIsSaving(true);
    try {
      const recordData = {
        consecutiveNumber: editingRecord?.consecutiveNumber || nextConsecutiveNumber,
        date: formData.date,
        vehicleId: formData.vehicleId,
        serviceType: formData.serviceType || 'Mantenimiento General',
        description: formData.description,
        quoteNumber: formData.quoteNumber,
        quoteCost: Number(formData.quoteCost) || 0,
        paymentMethod: formData.paymentMethod ? formData.paymentMethod as MaintenanceRecord['paymentMethod'] : undefined,
        invoiceNumber: formData.invoiceNumber || undefined,
        invoiceAmount: formData.invoiceAmount ? Number(formData.invoiceAmount) : undefined,
        odometer: Number(formData.odometer) || 0,
        provider: formData.provider,
        providerContact: formData.providerContact || undefined,
        entryDate: formData.entryDate,
        exitDate: formData.exitDate || undefined,
        estimatedDeliveryDate: formData.estimatedDeliveryDate || undefined,
        internalDocumentNumber: formData.internalDocumentNumber || undefined,
        status: formData.status
      };

      if (editingRecord) {
        await onUpdateRecord({ ...recordData, id: editingRecord.id });
      } else {
        await onAddRecord(recordData);
      }
      setShowModal(false);
      resetForm();
      setFormError('');
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error al guardar mantenimiento";
      showFormError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const resetForm = () => {
    setFormError('');
    setEditingRecord(null);
    setFormStep(1);
    setFormData({ 
      date: getLocalDateInputValue(),
      vehicleId: '', 
      serviceType: '', 
      description: '', 
      quoteNumber: '', 
      quoteCost: '', 
      paymentMethod: '',
      invoiceNumber: '', 
      invoiceAmount: '', 
      odometer: '', 
      provider: '',
      providerContact: '',
      entryDate: getLocalDateTimeInputValue(),
      exitDate: '',
      estimatedDeliveryDate: '',
      internalDocumentNumber: '',
      status: 'scheduled' 
    });
  };

  const statusMap: Record<string, string> = {
    scheduled: 'PROGRAMADO',
    'in-progress': 'EN TALLER',
    completed: 'COMPLETADO',
    cancelled: 'CANCELADO'
  };

  // Variables institucionales para impresión
  // Normalizar la ruta del logo (convertir rutas relativas a absolutas)
  const defaultLogo = '/images/logo-dif.png';
  const rawLogo = String(settingsMap['APP_LOGO'] || defaultLogo).trim();
  const appLogo = (() => {
    if (!rawLogo) return defaultLogo;
    if (/^(https?:|data:|blob:)/i.test(rawLogo)) return rawLogo;
    if (rawLogo.startsWith('./')) return `/${rawLogo.slice(2)}`;
    if (rawLogo.startsWith('/')) return rawLogo;
    if (/^[a-zA-Z]:\\/.test(rawLogo) || rawLogo.startsWith('\\\\')) return defaultLogo;
    return `/${rawLogo.replace(/^\/+/, '')}`;
  })();
  const directorName = settingsMap['INSTITUTION_HEAD_NAME'] || 'Director General';
  const administrativeCoordinatorName = settingsMap['ADMINISTRATIVE_COORDINATOR_NAME'] || 'Coordinador Administrativo';
  const administrativeCoordinatorPos = settingsMap['ADMINISTRATIVE_COORDINATOR_POS'] || 'Coordinador Administrativo';

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20">
      <style>{`
        /* ========================================
           PRINT STYLES - MAINTENANCE SERVICE ORDER
           FORMAL DOCUMENT DESIGN
           ======================================== */
        @media print {
          /* Page Setup - Letter Portrait */
          @page {
            size: letter portrait;
            margin: 1.5cm 1.5cm 2.5cm 1.5cm;
          }

          @page maintenance-report {
            size: letter landscape;
            margin: 1cm;
          }
          
          /* Hide everything except printable area */
          body * {
            visibility: hidden;
          }
          
          #maintenance-printable, #maintenance-printable *,
          #maintenance-report-printable, #maintenance-report-printable * {
            visibility: visible;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
          
          #maintenance-printable,
          #maintenance-report-printable {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            padding: 0;
            margin: 0;
            background: white !important;
            font-family: Aptos, "Segoe UI", system-ui, sans-serif;
            font-size: 10pt;
            line-height: 1.4;
          }
          
          .no-print { display: none !important; }
          
          /* ========================================
             TYPOGRAPHY - FORMAL DOCUMENT STANDARDS
             ======================================== */
          #maintenance-printable h1,
          #maintenance-printable h2,
          #maintenance-printable h3,
          #maintenance-printable h4,
          #maintenance-report-printable h1,
          #maintenance-report-printable h2,
          #maintenance-report-printable h3,
          #maintenance-report-printable h4 {
            page-break-after: avoid;
            orphans: 3;
            widows: 3;
          }
          
          #maintenance-printable p,
          #maintenance-report-printable p {
            orphans: 3;
            widows: 3;
          }
          
          /* ========================================
             PAGE BREAK CONTROLS
             ======================================== */
          #maintenance-printable .break-inside-avoid,
          #maintenance-report-printable .break-inside-avoid {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          
          /* ========================================
             OVERFLOW HANDLING - CONTENT VALIDATION
             ======================================== */
          #maintenance-printable .overflow-truncate,
          #maintenance-printable .print-truncate {
            max-width: 200px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
          }
          
          #maintenance-printable .overflow-wrap {
            word-wrap: break-word;
            overflow-wrap: break-word;
            hyphens: auto;
            max-width: 250px;
          }
          
          /* Long text cells */
          #maintenance-printable .text-wrap {
            white-space: normal;
            word-wrap: break-word;
            max-width: 300px;
          }
          
          /* ========================================
             TABLE STYLING - FORMAL DOCUMENT
             ======================================== */
          #maintenance-printable table,
          #maintenance-report-printable table {
            width: 100% !important;
            border-collapse: collapse;
            page-break-inside: avoid;
          }
          
          #maintenance-printable th,
          #maintenance-printable td,
          #maintenance-report-printable th,
          #maintenance-report-printable td {
            padding: 8px 12px !important;
            border: 1px solid #e2e8f0 !important;
            vertical-align: middle;
          }
          
          #maintenance-printable th,
          #maintenance-report-printable th {
            background-color: #f8fafc !important;
            font-weight: 700;
            text-transform: uppercase;
            font-size: 8pt;
            letter-spacing: 0.05em;
          }

          #maintenance-report-printable {
            page: maintenance-report;
            font-size: 8.5pt;
            line-height: 1.25;
          }

          #maintenance-report-printable table {
            table-layout: fixed;
            page-break-inside: auto;
          }

          #maintenance-report-printable th,
          #maintenance-report-printable td {
            padding: 5px 6px !important;
            font-size: 7.8pt;
            line-height: 1.25;
            vertical-align: top;
            word-break: normal;
            overflow-wrap: anywhere;
          }

          #maintenance-report-printable th {
            font-size: 7.2pt;
            white-space: nowrap;
          }

          #maintenance-report-printable .report-status-cell {
            font-size: 6.6pt !important;
            line-height: 1.05;
            overflow-wrap: normal;
            word-break: normal;
          }

          #maintenance-report-printable tr {
            page-break-inside: avoid;
          }
          
          /* ========================================
             FORMAL DOCUMENT ELEMENTS
             ======================================== */
          /* Header styling */
          #maintenance-printable .print-header,
          #maintenance-report-printable .print-header {
            border-bottom: 3px solid #1e293b;
            padding-bottom: 1rem;
            margin-bottom: 1.5rem;
          }
          
          /* Section titles */
          #maintenance-printable .section-title {
            background-color: #1e293b !important;
            color: white !important;
            padding: 6px 12px;
            font-size: 9pt;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.1em;
            margin-bottom: 1rem;
            display: inline-block;
          }
          
          /* Info boxes */
          #maintenance-printable .info-box {
            border: 1px solid #e2e8f0 !important;
            background-color: #f8fafc !important;
            padding: 16px !important;
            border-radius: 8px;
          }
          
           /* ========================================
              SIGNATURE SECTION - FLOWING WITH CONTENT
              ======================================== */
           #maintenance-printable .signature-section {
             page-break-inside: avoid;
             margin-top: 2rem;
           }
           
           #maintenance-printable .signature-line {
             border-top: 2px solid #1e293b;
             padding-top: 0.5rem;
             min-width: 200px;
           }
          
          /* ========================================
             FOOTER STYLING
             ======================================== */
          #maintenance-printable .print-footer {
            border-top: 1px solid #e2e8f0;
            padding-top: 0.5rem;
            font-size: 7pt;
            color: #94a3b8;
            text-align: center;
          }
        }
      `}</style>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="page-title">Gestión de Mantenimiento</h2>
          <p className="page-subtitle">Control de servicios y facturación</p>
        </div>
        <button 
          onClick={() => { resetForm(); setShowModal(true); }}
          className="btn btn-primary"
        >
          <span className="material-symbols-outlined ui-icon">build</span>
          Nuevo Servicio
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6 no-print">
        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600"><span className="material-symbols-outlined text-lg">payments</span></div>
            <span className="text-xs font-medium text-text-muted">Total Facturado</span>
          </div>
          <p className="text-xl font-semibold text-text">${(stats.totalInvoiced || 0).toLocaleString()}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600"><span className="material-symbols-outlined text-lg">request_quote</span></div>
            <span className="text-xs font-medium text-text-muted">En Curso</span>
          </div>
          <p className="text-xl font-semibold text-text">${(stats.totalQuoted || 0).toLocaleString()}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600"><span className="material-symbols-outlined text-lg">car_repair</span></div>
            <span className="text-xs font-medium text-text-muted">En Taller</span>
          </div>
          <p className="text-xl font-semibold text-text">{stats.inWorkshop || 0}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="size-9 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600"><span className="material-symbols-outlined text-lg">task_alt</span></div>
            <span className="text-xs font-medium text-text-muted">Completados</span>
          </div>
          <p className="text-xl font-bold text-text">{stats.completed || 0}</p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3 mb-2">
            <div className="size-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600"><span className="material-symbols-outlined text-lg">block</span></div>
            <span className="text-xs font-medium text-text-muted">Cancelados</span>
          </div>
          <p className="text-xl font-bold text-text">{stats.cancelled || 0}</p>
        </div>
      </div>

      <div className="card no-print">
        <div className="px-4 py-3 border-b border-border bg-surface-subtle grid grid-cols-1 gap-3">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button onClick={() => setFilterStatus('todos')} className={`filter-pill ${filterStatus === 'todos' ? 'filter-pill-active' : 'filter-pill-inactive'}`}>Todos</button>
            <button onClick={() => setFilterStatus('in-progress')} className={`filter-pill ${filterStatus === 'in-progress' ? 'filter-pill-warning' : 'filter-pill-inactive'}`}>En Taller</button>
            <button onClick={() => setFilterStatus('scheduled')} className={`filter-pill ${filterStatus === 'scheduled' ? 'filter-pill-info' : 'filter-pill-inactive'}`}>Programados</button>
            <button onClick={() => setFilterStatus('completed')} className={`filter-pill ${filterStatus === 'completed' ? 'filter-pill-success' : 'filter-pill-inactive'}`}>Completados</button>
            <button onClick={() => setFilterStatus('cancelled')} className={`filter-pill ${filterStatus === 'cancelled' ? 'filter-pill-active' : 'filter-pill-inactive'}`}>Cancelados</button>
          </div>
          <div className="grid min-w-0 grid-cols-1 sm:grid-cols-2 2xl:grid-cols-12 items-center gap-3">
            <div className="min-w-0 2xl:col-span-3">
              <SearchableDropdown
                id="maintenance-filter-vehicle"
                label="Filtrar por vehículo"
                value={filterVehicleId}
                options={filterVehicleDropdownOptions}
                placeholder="Todos los vehículos"
                disabled={false}
                compact
                hideLabel
                required={false}
                clearValueOnSearch={false}
                showHelperText={false}
                listboxClassName="absolute left-0 top-full z-50 mt-1 w-full"
                onValueChange={setFilterVehicleId}
              />
            </div>
            <div className="min-w-0 2xl:col-span-3">
              <SearchableDropdown
                id="maintenance-filter-provider"
                label="Filtrar por proveedor"
                value={filterProvider}
                options={filterProviderDropdownOptions}
                placeholder="Todos los proveedores"
                disabled={false}
                compact
                hideLabel
                required={false}
                clearValueOnSearch={false}
                showHelperText={false}
                listboxClassName="absolute left-0 top-full z-50 mt-1 w-full"
                onValueChange={setFilterProvider}
              />
            </div>
            <label className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 2xl:col-span-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-text-muted">Desde</span>
              <input
                type="date"
                value={filterStartDate}
                onChange={e => setFilterStartDate(e.target.value)}
                className="min-w-0 w-full bg-surface border border-border rounded-md px-3 py-2 text-xs font-bold outline-none focus:border-primary"
                aria-label="Fecha inicial"
              />
            </label>
            <label className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 2xl:col-span-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-text-muted">Hasta</span>
              <input
                type="date"
                value={filterEndDate}
                onChange={e => setFilterEndDate(e.target.value)}
                className="min-w-0 w-full bg-surface border border-border rounded-md px-3 py-2 text-xs font-bold outline-none focus:border-primary"
                aria-label="Fecha final"
              />
            </label>
            <div className="col-span-1 flex min-w-0 flex-wrap items-center justify-end gap-2 sm:col-span-2 2xl:col-span-2">
            {(filterVehicleId !== 'todos' || filterProvider !== 'todos' || filterStartDate || filterEndDate) && (
              <button onClick={() => { setFilterVehicleId('todos'); setFilterProvider('todos'); setFilterStartDate(''); setFilterEndDate(''); }} className="btn btn-ghost text-xs shrink-0 whitespace-nowrap">
                <span className="material-symbols-outlined ui-icon">backspace</span> Limpiar
              </button>
            )}
            <button onClick={handleOpenMaintenanceReport} className="btn btn-ghost text-xs shrink-0 whitespace-nowrap">
              <span className="material-symbols-outlined ui-icon">picture_as_pdf</span> Reporte PDF
            </button>
            </div>
          </div>
        </div>
        {(filterVehicleId !== 'todos' || filterProvider !== 'todos' || filterStartDate || filterEndDate) && (
          <div className="px-6 py-2 bg-surface border-b border-border text-[11px] font-bold text-text-muted">
            Rango aplicado: {filterStartDate || 'inicio'} a {filterEndDate || 'hoy'} · {sortedRecords.length} registros
          </div>
        )}

        {(filterVehicleId !== 'todos' || filterProvider !== 'todos' || filterStartDate || filterEndDate) && (
          <div className="px-6 py-2 bg-surface border-b border-border text-[11px] font-bold text-text-muted">
            Vehiculo: {selectedFilterVehicleLabel} · Proveedor: {selectedFilterProviderLabel}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="table-professional table-density-compact">
            <thead>
              <tr>
                <SortableTh label="Servicio" sortKey="service" sortConfig={sortConfig} onSort={requestSort} className="px-5" />
                <SortableTh label="Vehículo" sortKey="vehicle" sortConfig={sortConfig} onSort={requestSort} className="px-5" />
                <SortableTh label="Estado" sortKey="status" sortConfig={sortConfig} onSort={requestSort} className="px-5" />
                <SortableTh label="Cotización" sortKey="quote" sortConfig={sortConfig} onSort={requestSort} className="px-5 text-right" align="right" />
                <SortableTh label="Factura" sortKey="invoice" sortConfig={sortConfig} onSort={requestSort} className="px-5 text-right" align="right" />
                <th className="px-5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedRecords.map((record) => {
                const vehicle = vehicles.find(v => v.id === record.vehicleId);
                const serviceLabel = record.serviceType || 'OTRO';
                const statusLabel = statusMap[record.status] || (record.status || 'PENDIENTE').toUpperCase();

                return (
                  <tr key={record.id} className="hover:bg-surface-subtle/80 transition-colors group">
                    <td className="px-8 py-5">
                      <p className="font-black text-text text-[13px] tracking-tight">{serviceLabel}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        {record.consecutiveNumber && <p className="text-[9px] font-black text-blue-600 uppercase tracking-wider">N° {record.consecutiveNumber}</p>}
                        {record.internalDocumentNumber && <p className="text-[9px] font-black text-indigo-600 uppercase tracking-wider">OFICIO: {record.internalDocumentNumber}</p>}
                      </div>
                      <p className="text-[10px] text-text-muted font-bold uppercase tracking-wider">{formatDate(record.date)}</p>
                    </td>
                    <td className="px-8 py-5">
                      <p className="font-black text-text text-[13px] tracking-tight">{vehicle?.plate || 'S/P'} - {vehicle?.model || 'Desconocido'}</p>
                      <p className="text-[10px] text-primary font-bold uppercase tracking-widest overflow-truncate">{record.provider}</p>
                      {record.providerContact && <p className="text-[9px] text-text-muted font-bold uppercase">Enc: {record.providerContact}</p>}
                    </td>
                    <td className="px-8 py-5">
                      <span className={`inline-flex items-center px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-widest border ${
                        record.status === 'completed' ? 'bg-green-50 text-green-700 border-green-200' :
                        record.status === 'in-progress' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                        record.status === 'scheduled' ? 'bg-amber-50 text-amber-700 border-amber-200' :
                        'bg-surface-subtle text-text-muted border-border'
                      }`}>
                        {statusLabel}
                      </span>
                      {record.status === 'in-progress' && record.estimatedDeliveryDate && (
                        <p className="text-[9px] font-bold text-text-muted mt-1 uppercase">
                          Entr. Est.: {formatDate(record.estimatedDeliveryDate)}
                        </p>
                      )}
                    </td>
                    <td className="px-8 py-5 text-right font-bold text-text-muted text-xs">
                      ${(record.quoteCost || 0).toLocaleString()}
                      {record.quoteNumber && <p className="text-[9px] font-black text-slate-300">#{record.quoteNumber}</p>}
                    </td>
                    <td className="px-8 py-5 text-right">
                      {record.invoiceAmount ? (
                        <div>
                          <p className="font-black text-text text-sm">${(record.invoiceAmount || 0).toLocaleString()}</p>
                          <p className="text-[9px] font-black text-green-600 uppercase">Factura: {record.invoiceNumber}</p>
                          {record.paymentMethod && (
                            <p className="text-[9px] font-black text-text-muted uppercase">
                              Pago: {record.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-300 font-bold italic">Pendiente</span>
                      )}
                    </td>
                    <td className="px-8 py-5 text-right">
                      <div className="table-actions">
                        <button onClick={() => handlePrintRequest(record)} className="btn-icon btn-icon-success" aria-label="Imprimir Orden">
                            <span className="material-symbols-outlined ui-icon" aria-hidden="true">file_present</span>
                        </button>
                        <button onClick={() => handleEdit(record)} className="btn-icon btn-icon-primary" aria-label="Editar">
                            <span className="material-symbols-outlined ui-icon" aria-hidden="true">edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredRecords.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-8 py-20 text-center opacity-40">
                    <span className="material-symbols-outlined text-4xl block mb-2">inventory_2</span>
                    <p className="text-xs font-black uppercase tracking-widest">No hay registros de mantenimiento</p>
                    {(filterVehicleId !== 'todos' || filterProvider !== 'todos' || filterStartDate || filterEndDate) && (
                      <p className="text-[10px] font-bold uppercase tracking-widest mt-2">
                        Cambia el rango o usa Limpiar para ver todos.
                      </p>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-secondary/60 backdrop-blur-sm p-4 animate-in fade-in duration-300 no-print">
          <div role="dialog" aria-modal="true" aria-labelledby="maintenance-form-title" className={`bg-surface rounded-2xl w-full ${editingRecord ? 'max-w-4xl' : 'max-w-3xl'} border border-border overflow-hidden animate-in zoom-in-95 duration-300`}>
            <div className="px-8 py-6 border-b border-border flex justify-between items-center bg-surface-subtle/50">
              <div>
                <h3 id="maintenance-form-title" className="text-xl font-black text-text tracking-tight">
                  {editingRecord ? 'Actualizar Reporte de Servicio' : 'Registrar servicio de mantenimiento'}
                </h3>
                <p className="text-xs font-semibold text-text-muted mt-1">
                  {editingRecord
                    ? 'Actualiza los datos del ingreso, el taller y la facturación.'
                    : 'Completa tres pasos para registrar el ingreso y dar seguimiento al servicio.'}
                </p>
              </div>
              <button onClick={() => !isSaving && setShowModal(false)} disabled={isSaving} className="size-10 rounded-lg hover:bg-surface transition-all flex items-center justify-center text-text-muted" aria-label="Cerrar modal">
                <span className="material-symbols-outlined" aria-hidden="true">close</span>
              </button>
            </div>
            
            <form ref={formRef} onSubmit={handleSubmit} autoComplete="off" className="p-6 sm:p-8 overflow-y-auto max-h-[80vh] custom-scrollbar">
              {!editingRecord && (
                <div className="mb-7 space-y-4">
                  <ol className="grid grid-cols-3 gap-2" aria-label="Pasos para registrar un servicio de mantenimiento">
                    {MAINTENANCE_FORM_STEPS.map((step, index) => {
                      const stepNumber = index + 1;
                      const isCurrent = formStep === stepNumber;
                      const isComplete = formStep > stepNumber;
                      return (
                        <li key={step.label}>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => navigateToFormStep(stepNumber)}
                            aria-current={isCurrent ? 'step' : undefined}
                            aria-label={`Ir al paso ${stepNumber}: ${step.title}`}
                            className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-3 text-left transition-colors sm:px-3 ${
                              isCurrent
                                ? 'border-primary bg-primary/5 text-primary hover:bg-primary/10'
                                : isComplete
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-border bg-surface text-text-muted hover:border-primary/50 hover:bg-primary/5 hover:text-text'
                            }`}
                          >
                            <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                              isCurrent ? 'bg-primary text-white' : isComplete ? 'bg-emerald-600 text-white' : 'bg-surface-subtle text-text-muted'
                            }`}>
                              {isComplete
                                ? <span className="material-symbols-outlined text-base" aria-hidden="true">check</span>
                                : stepNumber}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[10px] font-black uppercase tracking-widest">{step.label}</span>
                              <span className="hidden text-[9px] font-semibold text-text-muted sm:block">{step.title}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>

                  <div role="status" aria-live="polite" className="flex items-start gap-3 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3">
                    <span className="material-symbols-outlined mt-0.5 text-primary" aria-hidden="true">{activeFormStep.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-text">Paso {formStep} de {MAINTENANCE_FORM_STEPS.length} · {activeFormStep.title}</p>
                      <p className="mt-0.5 text-xs text-text-muted">{activeFormStep.description}</p>
                    </div>
                    <span className="shrink-0 text-[9px] font-bold text-text-muted">* Obligatorio</span>
                  </div>

                  {formStep === 1 && vehicleDropdownOptions.length === 0 && (
                    <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
                      No hay vehículos disponibles. Registra uno en el módulo Vehículos antes de crear el servicio.
                    </p>
                  )}
                  {formStep === 1 && formServiceTypeDropdownOptions.length === 0 && (
                    <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
                      No hay tipos de servicio disponibles. Agrégalos en Catálogos para poder continuar.
                    </p>
                  )}
                  {formStep === 1 && formProviderOptions.length === 0 && (
                    <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
                      Antes de avanzar, asegúrate de tener al menos un taller registrado en Catálogos.
                    </p>
                  )}
                  {formStep === 2 && formProviderOptions.length === 0 && (
                    <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800">
                      No hay talleres registrados. Agrega un proveedor en Catálogos para poder continuar.
                    </p>
                  )}
                </div>
              )}

              {formError && (
                <p role="alert" className="mb-6 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-600">
                  {formError}
                </p>
              )}

              <div className={`grid grid-cols-1 ${editingRecord ? 'md:grid-cols-2' : ''} gap-8`}>
                {(editingRecord || formStep < 3) && (
                  <div className="space-y-6">
                    {(editingRecord || formStep === 1) && (
                      <section className="space-y-6">
                        {/* SECCIÓN BÁSICA */}
                  {/* Header de sección */}
                  <div className="flex items-center gap-3 pb-2">
                    <div className="size-8 bg-blue-100 rounded-lg flex items-center justify-center">
                      <span className="material-symbols-outlined text-blue-600 text-lg" aria-hidden="true">directions_car</span>
                    </div>
                    <h4 className="text-sm font-black text-text uppercase tracking-wider">Datos del Servicio</h4>
                  </div>
                  
                  <div className="bg-surface p-6 rounded-2xl border border-border space-y-4">
                    <div className="space-y-2">
                      <label htmlFor="maintenance-request-date" className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">
                        Fecha de solicitud *
                      </label>
                      <input
                        id="maintenance-request-date"
                        type="date"
                        required
                        disabled={isSaving}
                        className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all"
                        value={formData.date}
                        onChange={e => setFormData(previous => ({ ...previous, date: e.target.value }))}
                      />
                      <p className="ml-1 text-[10px] font-semibold text-text-muted">
                        La fecha de hoy viene seleccionada; cámbiala si la solicitud se recibió otro día.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Consecutivo</label>
                        <div className="w-full bg-blue-50 border border-blue-200 rounded-md px-4 py-3 text-sm font-black text-blue-700">
                          {editingRecord?.consecutiveNumber || nextConsecutiveNumber}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">N° de Oficio</label>
                        <input disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all uppercase" placeholder="Ej. 135/2023" value={formData.internalDocumentNumber} onChange={e => setFormData({...formData, internalDocumentNumber: e.target.value})} />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <SearchableDropdown
                        id="maintenance-vehicle"
                        label="Vehículo *"
                        value={formData.vehicleId}
                        options={vehicleDropdownOptions}
                        placeholder="Buscar vehículo..."
                        helperText={vehicleDropdownOptions.length === 0
                          ? 'No hay vehículos registrados. Agrega uno en el módulo Vehículos.'
                          : 'Escribe para buscar y selecciona el vehículo que ingresará al taller.'}
                        disabled={isSaving}
                        listboxClassName="w-[calc(100%_+_4rem)] max-w-[calc(100vw_-_2rem)]"
                        onValueChange={vehicleId => {
                          setFormData(previous => ({ ...previous, vehicleId }));
                          setFormError('');
                        }}
                      />
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Kilometraje actual (km) *</label>
                        <input type="number" min="0" required disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" value={formData.odometer} onChange={e => setFormData({...formData, odometer: e.target.value})} />
                      </div>
                    </div>
                      <SearchableDropdown
                        id="maintenance-service-type"
                        label="Tipo de servicio *"
                        value={formData.serviceType}
                        options={formServiceTypeDropdownOptions}
                        placeholder="Buscar tipo de servicio..."
                        helperText={formServiceTypeDropdownOptions.length === 0
                          ? 'No hay tipos registrados. Agrégalos en Catálogos antes de continuar.'
                          : 'Busca y selecciona el servicio que se realizará.'}
                        disabled={isSaving}
                        onValueChange={serviceType => {
                          setFormData(previous => ({ ...previous, serviceType }));
                          setFormError('');
                        }}
                      />
                    <div className="space-y-2">
                      <label htmlFor="maintenance-description" className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Descripción del servicio *</label>
                      <textarea id="maintenance-description" rows={4} required disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none resize-none focus:bg-surface focus:border-primary transition-all" placeholder="Describe qué se debe revisar o reparar..." value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} />
                    </div>
                  </div>
                      </section>
                    )}

                    {(editingRecord || formStep === 2) && (
                      <section className="space-y-6">
                  {/* Header de sección */}
                  <div className="flex items-center gap-3 pb-2 pt-4">
                    <div className="size-8 bg-amber-100 rounded-lg flex items-center justify-center">
                      <span className="material-symbols-outlined text-amber-600 text-lg" aria-hidden="true">build</span>
                    </div>
                    <h4 className="text-sm font-black text-text uppercase tracking-wider">Control de Taller</h4>
                  </div>

                  <div className="bg-surface p-6 rounded-2xl border border-border space-y-4">
                    <SearchableDropdown
                      id="maintenance-provider"
                      label="Proveedor / taller *"
                      value={formData.provider}
                      options={formProviderDropdownOptions}
                      placeholder="Buscar proveedor..."
                      helperText={formProviderOptions.length === 0
                        ? 'No hay talleres registrados. Agrega un proveedor en Catálogos para continuar.'
                        : 'Busca y selecciona el taller que atenderá el vehículo.'}
                      disabled={isSaving}
                      onValueChange={provider => {
                        const selectedSupplier = suppliers.find(supplier => String(supplier.name || '').trim() === provider);
                        const editingProvider = String(editingRecord?.provider || '').trim();
                        const retainedContact = provider && provider === editingProvider
                          ? String(editingRecord?.providerContact || '')
                          : '';

                        setFormData(previous => ({
                          ...previous,
                          provider,
                          providerContact: provider
                            ? selectedSupplier ? String(selectedSupplier.contact || '') : retainedContact
                            : ''
                        }));
                        setFormError('');
                      }}
                    />
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">
                        Encargado 
                        {formData.provider && formData.providerContact && <span className="ml-1 text-green-600">(auto-completado)</span>}
                      </label>
                      <input disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" placeholder="Nombre del contacto" value={formData.providerContact} onChange={e => setFormData({...formData, providerContact: e.target.value})} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Estado *</label>
                        <select required disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" value={formData.status} onChange={e => setFormData({...formData, status: e.target.value as any})}>
                          <option value="scheduled">Programado</option>
                          <option value="in-progress">En Proveedor</option>
                          <option value="completed">Completado</option>
                          <option value="cancelled">Cancelado</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Fecha de ingreso *</label>
                        <input type="datetime-local" required disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" value={formData.entryDate} onChange={e => setFormData({...formData, entryDate: e.target.value})} />
                      </div>
                    </div>
                    <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Fecha de Entrega Estimada</label>
                        <input type="date" disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" value={formData.estimatedDeliveryDate} onChange={e => setFormData({...formData, estimatedDeliveryDate: e.target.value})} />
                    </div>
                  </div>
                      </section>
                    )}
                </div>
                )}

                {/* SECCIÓN FINANCIERA */}
                {(editingRecord || formStep === 3) && (
                <div className="space-y-6">
                  {/* Header de sección */}
                  <div className="flex items-center gap-3 pb-2">
                    <div className="size-8 bg-green-100 rounded-lg flex items-center justify-center">
                      <span className="material-symbols-outlined text-green-600 text-lg" aria-hidden="true">request_quote</span>
                    </div>
                    <h4 className="text-sm font-black text-text uppercase tracking-wider">Control Financiero</h4>
                  </div>

                  <div className="bg-surface p-6 rounded-2xl border border-border space-y-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Presupuesto (Cotización)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">N° de Cotización</label>
                        <input disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" value={formData.quoteNumber} onChange={e => setFormData({...formData, quoteNumber: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Monto cotizado ($) *</label>
                        <input type="number" min="0" step="0.01" required disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-black outline-none focus:bg-surface focus:border-primary transition-all" value={formData.quoteCost} onChange={e => setFormData({...formData, quoteCost: e.target.value})} />
                      </div>
                    </div>
                  </div>

                  <div className="bg-surface p-6 rounded-2xl border border-border space-y-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-black text-text-muted uppercase tracking-widest">Facturación (Liquidación)</span>
                      <span className="bg-green-100 text-green-700 text-[9px] font-black px-2 py-0.5 rounded uppercase">Obligatorio al completar</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">N° de Factura</label>
                        <input disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" value={formData.invoiceNumber} onChange={e => setFormData({...formData, invoiceNumber: e.target.value})} />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Monto ($)</label>
                        <input type="number" min="0" step="0.01" disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-black outline-none focus:bg-surface focus:border-primary transition-all" value={formData.invoiceAmount} onChange={e => setFormData({...formData, invoiceAmount: e.target.value})} />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Método de Pago</label>
                        <select
                          disabled={isSaving}
                          className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all"
                          value={formData.paymentMethod}
                          onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })}
                        >
                          <option value="">Seleccionar...</option>
                          <option value="transferencia">Transferencia</option>
                          <option value="efectivo">Efectivo</option>
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">Fecha de Salida Real</label>
                        <input type="date" disabled={isSaving} className="w-full bg-surface-subtle border border-border rounded-md px-4 py-3 text-sm font-bold outline-none focus:bg-surface focus:border-primary transition-all" value={formData.exitDate} onChange={e => setFormData({...formData, exitDate: e.target.value})} />
                      </div>
                    </div>
                  </div>

                  {/* Resumen financiero */}
                  <div className="p-6 bg-slate-800 rounded-2xl text-white">
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest opacity-60">Variación Presupuestaria</p>
                        <p className={`text-2xl font-black mt-1 ${(Number(formData.quoteCost) - Number(formData.invoiceAmount || 0)) < 0 ? 'text-rose-400' : 'text-green-400'}`}>
                          ${Math.abs(Number(formData.quoteCost) - Number(formData.invoiceAmount || 0)).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-black uppercase tracking-widest opacity-60">Estado</p>
                        <p className={`text-sm font-black mt-1 ${(Number(formData.quoteCost) - Number(formData.invoiceAmount || 0)) < 0 ? 'text-rose-400' : 'text-green-400'}`}>
                          {(Number(formData.quoteCost) - Number(formData.invoiceAmount || 0)) < 0 ? 'EXCEDENTE' : 'DENTRO PRESUPUESTO'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                )}
              </div>

              <div className="pt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button" disabled={isSaving}
                  onClick={() => setShowModal(false)}
                  className="rounded-xl px-5 py-3 text-[11px] font-black uppercase tracking-widest text-text-muted transition-all hover:bg-surface-subtle disabled:opacity-50"
                >
                  Cancelar
                </button>
                <div className="flex justify-end gap-3">
                  {!editingRecord && formStep > 1 && (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => goToFormStep(formStep - 1)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-5 py-3 text-[11px] font-black uppercase tracking-widest text-text transition-all hover:bg-surface-subtle disabled:opacity-50"
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_back</span>
                      Atrás
                    </button>
                  )}
                  {!editingRecord && formStep < MAINTENANCE_FORM_STEPS.length ? (
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleContinue}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-[11px] font-black uppercase tracking-widest text-white transition-all hover:opacity-90 disabled:opacity-60"
                    >
                      Continuar
                      <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_forward</span>
                    </button>
                  ) : (
                    <button
                      type="submit" disabled={isSaving}
                      className="inline-flex items-center justify-center gap-3 rounded-xl bg-primary px-6 py-3 text-[11px] font-black uppercase tracking-widest text-white transition-all hover:opacity-90 disabled:opacity-80"
                    >
                      {isSaving ? (
                        <>
                          <span className="material-symbols-outlined animate-spin text-xl" aria-hidden="true">sync</span>
                          Sincronizando...
                        </>
                      ) : (
                        editingRecord ? 'Actualizar registro' : 'Guardar servicio'
                      )}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReportModal && reportFilters && (
        <div className="fixed inset-0 z-[180] flex items-center justify-center bg-secondary/60 backdrop-blur-sm p-4 no-print">
          <div className="bg-surface rounded-2xl w-full max-w-xl border border-border overflow-hidden shadow-2xl">
            <div className="px-6 py-5 border-b border-border flex items-start justify-between bg-surface-subtle/50">
              <div>
                <h3 className="text-lg font-black text-text">Reporte de mantenimiento</h3>
                <p className="text-xs font-semibold text-text-muted mt-1">El PDF usará los mismos registros que muestra la tabla.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="btn-icon"
                aria-label="Cerrar"
              >
                <span className="material-symbols-outlined ui-icon" aria-hidden="true">close</span>
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  ['Vehículo', reportFilters.vehicleLabel],
                  ['Proveedor', reportFilters.providerLabel],
                  ['Estado', reportFilters.statusLabel],
                  ['Periodo', reportDateRangeLabel],
                  ...(reportFilters.searchQuery ? [['Búsqueda', reportFilters.searchQuery]] : [])
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-border bg-surface-subtle/50 px-4 py-3">
                    <p className="text-[9px] font-black uppercase tracking-widest text-text-muted">{label}</p>
                    <p className="mt-1 break-words text-sm font-bold text-text">{value}</p>
                  </div>
                ))}
              </div>

              <p role="status" className="rounded-lg bg-primary/5 px-4 py-3 text-sm font-semibold text-text">
                {reportRecords.length} {reportRecords.length === 1 ? 'registro coincide' : 'registros coinciden'} con los filtros actuales.
              </p>

              {reportRecords.length === 0 && (
                <p className="text-xs font-semibold text-amber-700" role="alert">
                  Ajusta los filtros antes de generar el PDF.
                </p>
              )}

              <div className="flex justify-end gap-3 pt-1">
                <button type="button" onClick={() => setShowReportModal(false)} className="btn btn-ghost">
                  Cancelar
                </button>
                <button type="button" onClick={handleGenerateMaintenanceReport} disabled={reportRecords.length === 0} className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-50">
                  <span className="material-symbols-outlined ui-icon" aria-hidden="true">picture_as_pdf</span>
                  Generar PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VISTA PREVIA DEL HISTORIAL DE MANTENIMIENTO */}
      {showReportPreview && reportFilters && createPortal(
        <div id="maintenance-report-preview" className="fixed inset-0 z-[190] bg-surface flex flex-col overflow-y-auto">
          <style>{`
            @media print {
              @page { size: letter landscape; margin: 1cm; }

              html,
              body,
              #print-portal,
              #maintenance-report-preview {
                height: auto !important;
                min-height: 0 !important;
                overflow: visible !important;
              }

              body > #root {
                display: none !important;
              }

              body > #print-portal {
                position: static !important;
                display: block !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
              }

              #maintenance-report-preview {
                position: static !important;
                inset: auto !important;
                display: block !important;
                background: white !important;
              }

              #maintenance-report-preview > .flex-1 {
                display: block !important;
                padding: 0 !important;
                overflow: visible !important;
                background: white !important;
              }

              #maintenance-report-printable {
                page: auto !important;
                position: static !important;
                display: block !important;
                width: 100% !important;
                max-width: none !important;
                min-height: 0 !important;
                height: auto !important;
                overflow: visible !important;
                box-shadow: none !important;
                box-sizing: border-box !important;
              }

              #maintenance-report-printable .print-header,
              #maintenance-report-printable .report-summary,
              #maintenance-report-printable .report-filters {
                break-inside: avoid-page !important;
                page-break-inside: avoid !important;
              }

              #maintenance-report-printable .print-header {
                display: grid !important;
                grid-template-columns: minmax(0, 1fr) 215px !important;
                align-items: center !important;
                gap: 16px !important;
              }

              #maintenance-report-printable .print-header > div {
                min-width: 0 !important;
              }

              #maintenance-report-printable .print-header > div:first-child {
                display: grid !important;
                grid-template-columns: 80px minmax(0, 1fr) !important;
                gap: 16px !important;
              }

              #maintenance-report-printable .print-header span,
              #maintenance-report-printable .print-header p {
                white-space: normal !important;
                overflow-wrap: anywhere !important;
              }

              #maintenance-report-printable table {
                display: table !important;
                break-inside: auto !important;
                page-break-inside: auto !important;
              }

              #maintenance-report-printable thead {
                display: table-header-group !important;
              }

              #maintenance-report-printable tbody {
                display: table-row-group !important;
              }

              #maintenance-report-printable tr,
              #maintenance-report-printable td,
              #maintenance-report-printable th {
                break-inside: avoid-page !important;
                page-break-inside: avoid !important;
              }
            }
          `}</style>
          <div className="sticky top-0 bg-secondary p-4 flex justify-between items-center text-white shadow-lg no-print">
            <button onClick={() => setShowReportPreview(false)} className="bg-surface/10 px-4 py-2 rounded-lg font-bold text-xs hover:bg-surface/20 transition-all">Cerrar</button>
            <button onClick={() => window.print()} className="bg-primary px-8 py-2.5 rounded-md font-black text-[11px] uppercase tracking-widest flex items-center gap-2 hover:opacity-90 transition-all shadow-lg shadow-blue-500/20">
              <span className="material-symbols-outlined text-lg">picture_as_pdf</span> Imprimir PDF
            </button>
          </div>
          <div className="flex-1 bg-surface-subtle p-10 flex justify-center">
            <div id="maintenance-report-printable" className="bg-surface w-[27.94cm] min-h-[21.59cm] p-[1.2cm] shadow-2xl relative text-text">
              <div className="print-header flex justify-between items-center mb-6 border-b-4 border-slate-900 pb-5">
                <div className="flex items-center gap-5">
                  <img
                    src={appLogo}
                    alt="Logo"
                    className="w-20 object-contain"
                    onError={(event) => {
                      const img = event.currentTarget;
                      if (img.src.endsWith(defaultLogo)) return;
                      img.src = defaultLogo;
                    }}
                  />
                  <div className="flex flex-col">
                    <span className="text-base font-black text-text uppercase leading-none tracking-tight">Sistema para el Desarrollo Integral de la Familia</span>
                    <span className="text-base font-black text-text uppercase leading-tight tracking-tight">del Municipio de La Paz B.C.S.</span>
                    <span className="text-[8pt] font-bold uppercase text-text-muted mt-2 tracking-[0.2em]">Reporte de mantenimiento vehicular</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="inline-block bg-secondary text-white px-4 py-1.5 font-black text-[10pt] uppercase tracking-widest rounded-sm mb-2">
                    Reporte de mantenimiento
                  </div>
                  <p className="text-[8pt] font-black text-text-muted uppercase tracking-widest">Registros: {reportRecords.length}</p>
                  <p className="text-[8pt] text-text-muted font-bold mt-1">Emisión: {formatDate(new Date())}</p>
                </div>
              </div>

              <div className="report-filters rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 mb-5">
                <p className="text-[8pt] font-black uppercase tracking-widest text-slate-700 mb-1.5">Filtros aplicados</p>
                <div className="grid grid-cols-3 gap-x-4 gap-y-1 text-[8pt] text-slate-700">
                  <p><strong>Vehículo:</strong> {reportFilters.vehicleLabel}</p>
                  <p><strong>Proveedor:</strong> {reportFilters.providerLabel}</p>
                  <p><strong>Estado:</strong> {reportFilters.statusLabel}</p>
                  <p><strong>Periodo:</strong> {reportDateRangeLabel}</p>
                  {reportFilters.searchQuery && <p className="col-span-2"><strong>Búsqueda:</strong> {reportFilters.searchQuery}</p>}
                </div>
              </div>

              <div className="report-summary grid grid-cols-4 gap-4 mb-6">
                <div className="bg-blue-50 border border-blue-100 p-3 rounded-lg">
                  <p className="text-[8pt] font-black text-blue-600 uppercase tracking-widest mb-1">Cotizado</p>
                  <p className="text-xl font-black text-text">${reportTotals.quoted.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
                </div>
                <div className="bg-emerald-50 border border-emerald-100 p-3 rounded-lg">
                  <p className="text-[8pt] font-black text-emerald-600 uppercase tracking-widest mb-1">Facturado</p>
                  <p className="text-xl font-black text-text">${reportTotals.invoiced.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg">
                  <p className="text-[8pt] font-black text-slate-600 uppercase tracking-widest mb-1">Diferencia</p>
                  <p className="text-xl font-black text-text">${reportTotals.balance.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
                </div>
                <div className="bg-rose-50 border border-rose-100 p-3 rounded-lg">
                  <p className="text-[8pt] font-black text-rose-600 uppercase tracking-widest mb-1">Cancelados</p>
                  <p className="text-xl font-black text-text">{reportTotals.cancelled}</p>
                </div>
              </div>

              <table className="w-full border-collapse table-fixed text-[8.5pt] leading-tight">
                <colgroup>
                  <col className="w-[5%]" />
                  <col className="w-[8%]" />
                  <col className="w-[15%]" />
                  <col className="w-[20%]" />
                  <col className="w-[13%]" />
                  <col className="w-[8%]" />
                  <col className="w-[8%]" />
                  <col className="w-[11%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="px-2 py-2 text-[8pt]">Folio</th>
                    <th className="px-2 py-2 text-[8pt]">Fecha</th>
                    <th className="px-2 py-2 text-[8pt]">Vehículo</th>
                    <th className="px-2 py-2 text-[8pt]">Servicio / Descripción</th>
                    <th className="px-2 py-2 text-[8pt]">Proveedor</th>
                    <th className="px-2 py-2 text-[8pt]">Odómetro</th>
                    <th className="px-2 py-2 text-[8pt]">Estado</th>
                    <th className="px-2 py-2 text-[8pt]">Cotización</th>
                    <th className="px-2 py-2 text-[8pt]">Factura</th>
                  </tr>
                </thead>
                <tbody>
                  {reportRecords.map((record) => {
                    const vehicle = vehicles.find(item => item.id === record.vehicleId);
                    return (
                      <tr key={record.id}>
                        <td className="px-2 py-2 text-center font-black text-blue-700 align-top">{record.consecutiveNumber || '---'}</td>
                        <td className="px-2 py-2 text-center font-bold text-text-muted align-top whitespace-nowrap">{record.date ? formatDate(record.date) : '---'}</td>
                        <td className="px-2 py-2 align-top break-words">
                          <p className="font-black uppercase">{vehicle?.model || vehicle?.brand || '---'}</p>
                          <p className="text-[7pt] text-text-muted mt-1">{vehicle?.plate || 'Sin placas'}{vehicle?.economicNumber ? ` · Eco. ${vehicle.economicNumber}` : ''}</p>
                        </td>
                        <td className="px-2 py-2 align-top break-words">
                          <p className="font-black uppercase">{record.serviceType || '---'}</p>
                          {record.description && <p className="text-[7pt] text-text-muted mt-1">{record.description}</p>}
                        </td>
                        <td className="px-2 py-2 font-bold uppercase align-top break-words">{record.provider || '---'}</td>
                        <td className="px-2 py-2 text-right font-bold align-top whitespace-nowrap">{(Number(record.odometer) || 0).toLocaleString('es-MX')} km</td>
                        <td className="report-status-cell px-2 py-2 font-black uppercase align-top text-[9px] leading-tight whitespace-normal">{statusMap[record.status] || record.status}</td>
                        <td className="px-2 py-2 text-right font-black align-top whitespace-nowrap">${(Number(record.quoteCost) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
                        <td className="px-2 py-2 text-right font-black align-top whitespace-nowrap">
                          {(Number(record.invoiceAmount) || 0) > 0 ? `$${(Number(record.invoiceAmount) || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}` : 'PENDIENTE'}
                          {record.invoiceNumber && <p className="text-[7pt] font-bold text-text-muted uppercase">#{record.invoiceNumber}</p>}
                          {record.paymentMethod && <p className="text-[7pt] font-bold text-text-muted uppercase">{record.paymentMethod}</p>}
                        </td>
                      </tr>
                    );
                  })}
                  {reportRecords.length === 0 && (
                    <tr>
                      <td colSpan={9} className="text-center font-bold text-text-muted py-8">Sin registros con los filtros aplicados.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      , document.getElementById('print-portal')!)}

      {showPrintPreview && selectedRecord && (
        <div className="fixed inset-0 z-[200] bg-surface flex flex-col overflow-y-auto">
           <div className="sticky top-0 bg-secondary p-4 flex justify-between items-center text-white shadow-lg no-print">
             <button onClick={() => setShowPrintPreview(false)} className="bg-surface/10 px-4 py-2 rounded-lg font-bold text-xs hover:bg-surface/20 transition-all">Cerrar</button>
             <button onClick={() => window.print()} className="bg-primary px-8 py-2.5 rounded-md font-black text-[11px] uppercase tracking-widest flex items-center gap-2 hover:opacity-90 transition-all shadow-lg shadow-blue-500/20">
               <span className="material-symbols-outlined text-lg">picture_as_pdf</span> Imprimir Formato PDF
             </button>
           </div>
           <div className="flex-1 bg-surface-subtle p-10 flex justify-center">
              <div id="maintenance-printable" className="bg-surface w-[21.59cm] min-h-[27.94cm] p-[1.5cm] shadow-2xl relative text-text">
                
                {/* Header Institucional - Formal Design */}
                <div className="print-header flex justify-between items-center mb-8 border-b-4 border-slate-900 pb-6">
                  <div className="flex items-center gap-6">
                    <img
                      src={appLogo}
                      alt="Logo"
                      className="w-24 object-contain"
                      onError={(event) => {
                        const img = event.currentTarget;
                        if (img.src.endsWith(defaultLogo)) return;
                        img.src = defaultLogo;
                      }}
                    />
                    <div className="flex flex-col">
                      <span className="text-lg font-black text-text uppercase leading-none tracking-tight">Sistema para el Desarrollo Integral de la Familia</span>
                      <span className="text-lg font-black text-text uppercase leading-tight tracking-tight">del Municipio de La Paz B.C.S.</span>
                      <span className="text-[8pt] font-bold uppercase text-text-muted mt-2 tracking-[0.2em]">Coordinación de Parque Vehicular • Solicitud de Servicio</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="inline-block bg-secondary text-white px-4 py-1.5 font-black text-[10pt] uppercase tracking-widest rounded-sm mb-2">
                        Autorización de Cotización
                    </div>
                    <p className="text-xs font-bold text-text-muted">No. <span className="font-black text-blue-600 text-lg ml-1">{(selectedRecord.consecutiveNumber || '---')}</span></p>
                    <p className="text-xs font-bold text-text-muted">FOLIO INTERNO: <span className="font-black text-text text-lg ml-1">{(selectedRecord.internalDocumentNumber || 'S/N').toUpperCase()}</span></p>
                    <p className="text-[9pt] text-text-muted font-bold mt-1">Fecha: {formatDate(selectedRecord.date)}</p>
                    <p className="text-[8pt] text-slate-300 font-bold mt-1">Generado: {formatDateTime(new Date())}</p>
                  </div>
                </div>

                {/* Datos del Vehículo - Formal Table */}
                <div className="mb-8 mt-6 break-inside-avoid">
                    <div className="bg-secondary text-white px-4 py-1.5 text-[9pt] font-black uppercase tracking-widest mb-4 inline-block rounded-sm">
                        Datos de Identificación del Vehículo
                    </div>
                    <table className="w-full border-collapse">
                        <tbody>
                            <tr className="border-b border-border">
                                <td className="py-3 text-[9pt] font-black text-text-muted uppercase w-48">Unidad / Marca</td>
                                <td className="py-3 text-[11pt] font-bold text-text overflow-wrap" style={{maxWidth: '200px', wordWrap: 'break-word'}}>{vehicles.find(v => v.id === selectedRecord.vehicleId)?.model || '---'}</td>
                                <td className="py-3 text-[9pt] font-black text-text-muted uppercase w-32 text-right pr-4">Placas</td>
                                <td className="py-3 text-[14pt] font-black text-text tracking-widest">{vehicles.find(v => v.id === selectedRecord.vehicleId)?.plate || '---'}</td>
                            </tr>
                            <tr className="border-b border-border">
                                <td className="py-3 text-[9pt] font-black text-text-muted uppercase">Kilometraje</td>
                                <td className="py-3 text-[11pt] font-bold text-text">{(Number(selectedRecord.odometer) || 0).toLocaleString()} km</td>
                                <td className="py-3 text-[9pt] font-black text-text-muted uppercase text-right pr-4">Fecha Ingreso</td>
                                <td className="py-3 text-[11pt] font-bold text-text">{selectedRecord.entryDate ? formatDateTime(selectedRecord.entryDate) : '---'}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* Datos del Proveedor y Cotización - Info Box */}
                <div className="mb-8 info-box bg-surface-subtle border border-border rounded-lg p-6 break-inside-avoid">
                   <div className="grid grid-cols-2 gap-8">
                      <div>
                         <p className="text-[8pt] font-black text-text-muted uppercase tracking-widest mb-1">Taller / Proveedor</p>
                         <p className="text-[12pt] font-black text-text uppercase overflow-wrap" style={{maxWidth: '250px', wordWrap: 'break-word'}}>{selectedRecord.provider}</p>
                         <p className="text-[9pt] font-bold text-text-muted uppercase mt-1">Contacto: {selectedRecord.providerContact || 'Gerencia'}</p>
                      </div>
                      <div className="text-right border-l border-border pl-8">
                         <p className="text-[8pt] font-black text-text-muted uppercase tracking-widest mb-1">Monto de Cotización</p>
                         <p className="text-[20pt] font-black text-primary tracking-tighter">${(Number(selectedRecord.quoteCost) || 0).toLocaleString('es-MX', {minimumFractionDigits: 2})}</p>
                         <p className="text-[9pt] font-bold text-text-muted uppercase mt-1">Ref. Cotización: {selectedRecord.quoteNumber || 'S/N'}</p>
                         <p className="text-[9pt] font-bold text-text-muted uppercase mt-1">
                           Método de Pago: {selectedRecord.paymentMethod ? (selectedRecord.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo') : 'No especificado'}
                         </p>
                      </div>
                   </div>
                </div>

                {/* Descripción del Servicio - With Overflow Handling */}
                <div className="space-y-2 mb-12 break-inside-avoid">
                   <div className="bg-secondary text-white px-4 py-1.5 text-[9pt] font-black uppercase tracking-widest mb-4 inline-block rounded-sm">
                       Descripción / Servicio Solicitado
                   </div>
                   <div className="bg-surface p-4 rounded-lg border border-border">
                     <p className="text-[10pt] font-bold text-text uppercase mb-2 block">{selectedRecord.serviceType}</p>
                     <p className="text-[10pt] text-text leading-relaxed" style={{wordWrap: 'break-word', overflowWrap: 'break-word'}}>
                        {selectedRecord.description || 'Sin descripción detallada.'}
                     </p>
                   </div>
                </div>

                  {/* Firmas - Formal Signature Section */}
                  <div className="signature-section">
                      <div className="grid grid-cols-3 gap-12 text-center">
                         <div className="signature-line border-t-2 border-slate-900 pt-4">
                             <p className="text-[9pt] font-black uppercase text-text">{administrativeCoordinatorName}</p>
                             <p className="text-[7pt] font-bold text-text-muted mt-1 uppercase tracking-widest">{administrativeCoordinatorPos}</p>
                             <p className="text-[7pt] font-bold text-text-muted uppercase tracking-widest">Vo. Bo.</p>
                         </div>
                        <div className="signature-line border-t-2 border-slate-900 pt-4">
                            <p className="text-[9pt] font-black uppercase text-text">{directorName}</p>
                            <p className="text-[7pt] font-bold text-text-muted mt-1 uppercase tracking-widest">Director General</p>
                            <p className="text-[7pt] font-bold text-text-muted uppercase tracking-widest">Autorización</p>
                        </div>
                        <div className="signature-line border-t-2 border-slate-900 pt-4">
                            <p className="text-[9pt] font-black uppercase text-text">Nombre y Firma</p>
                            <p className="text-[7pt] font-bold text-text-muted mt-1 uppercase tracking-widest">Recibido</p>
                            <p className="text-[7pt] font-bold text-text-muted uppercase tracking-widest">Sello</p>
                        </div>
                      </div>
                           <div className="text-center mt-8 border-t border-border pt-2">
                        <p className="text-[7pt] font-black text-slate-300 uppercase tracking-[0.3em]">Sistema de Gestion de Parque Vehicular • DIF Municipal La Paz</p>
                    </div>
                  </div>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default Maintenance;
