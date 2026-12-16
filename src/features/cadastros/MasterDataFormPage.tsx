import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm, useWatch, type Control, type FieldErrors } from 'react-hook-form';
import { useParams } from 'react-router-dom';
import { HistoricoAuditoria } from '../auditoria/HistoricoAuditoria';
import type { TipoEntidadeAuditoria } from '../../types/auditoria';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { useQueryClient } from '@tanstack/react-query';
import { DateInput } from '../../components/forms/DateInput';
import { ComboBox, type ComboBoxOption } from '../../components/forms/ComboBox';
import {
  FieldError,
  FormActionPanel,
  ReadonlyField,
  ToggleField,
  formFieldClass,
  formLabelClass,
  formTextAreaClass
} from '../../components/forms/FormPrimitives';
import { Button } from '../../components/ui/Button';
import { PageState } from '../../components/states/PageState';
import { FormSection } from '../../components/layout';
import { applyApiErrorToForm } from '../../services/forms/applyServerValidationErrors';
import type { FormFieldConfig, MasterDataModuleConfig, SelectOption } from './module-config';
import { applyInputMask, extractDigits } from './input-masks';
import { CurrencyInput } from '../../shared/CurrencyInput';
import { handleIntegerPaste, keepOnlyDigits, parseIntegerInput, preventScientificNotation } from '../../shared/number-input';
import { QuickAddPessoaModal } from './quick-add/QuickAddPessoaModal';
import { QuickAddContaBancariaModal } from './quick-add/QuickAddContaBancariaModal';
import { BankIconPicker } from './BankIconPicker';
import { ColorPicker } from './ColorPicker';

const OPTIONS_LOAD_ERROR = 'Algumas listas de opções não puderam ser carregadas. Recarregue a página para tentar de novo.';

function buildFieldOptions(field: FormFieldConfig<Record<string, unknown>>, loadedOptions: Record<string, SelectOption[]>) {
  return [...(field.options ?? []), ...(loadedOptions[field.name] ?? [])];
}

type ContaGerencialOptionData = {
  codigo?: string | null;
  tipo?: string;
  contaPaiId?: string | null;
};

function getContaGerencialOptionData(option?: SelectOption) {
  return option?.data as ContaGerencialOptionData | undefined;
}

function buildNextContaGerencialCode(options: SelectOption[], contaPaiId?: string) {
  if (!contaPaiId) {
    const rootCodes = options
      .map((option) => getContaGerencialOptionData(option)?.codigo?.trim())
      .filter((code): code is string => typeof code === 'string' && code.length > 0)
      .filter((code) => !code.includes('.') && /^\d+$/.test(code));

    if (rootCodes.length === 0) return '';

    const maxRoot = Math.max(...rootCodes.map((code) => parseInt(code, 10)));
    return String(maxRoot + 1).padStart(2, '0');
  }

  const parentOption = options.find((option) => option.value === contaPaiId);
  const parentCode = getContaGerencialOptionData(parentOption)?.codigo?.trim();
  if (!parentCode) return '';

  const directChildCodes = options
    .filter((option) => getContaGerencialOptionData(option)?.contaPaiId === contaPaiId)
    .map((option) => getContaGerencialOptionData(option)?.codigo?.trim())
    .filter((code): code is string => Boolean(code));

  if (directChildCodes.length === 0) return `${parentCode}.01`;

  const maxSuffix = Math.max(
    ...directChildCodes
      .map((code) => {
        if (!code.startsWith(`${parentCode}.`)) return null;
        const suffix = code.slice(parentCode.length + 1);
        if (suffix.includes('.')) return null;
        const numericSuffix = Number.parseInt(suffix, 10);
        return Number.isNaN(numericSuffix) ? null : numericSuffix;
      })
      .filter((value): value is number => value !== null)
  );

  if (!Number.isFinite(maxSuffix)) return `${parentCode}.01`;
  return `${parentCode}.${String(maxSuffix + 1).padStart(2, '0')}`;
}

const pessoaPixTipoOptions: ComboBoxOption[] = [
  { label: 'CPF/CNPJ', value: 'CpfCnpj' },
  { label: 'Email', value: 'Email' },
  { label: 'Telefone', value: 'Telefone' },
  { label: 'Aleatória', value: 'Aleatoria' }
];

function getPixMaskKind(tipo?: string) {
  if (tipo === 'CpfCnpj') return 'cpfCnpj';
  if (tipo === 'Telefone') return 'phone';
  return undefined;
}

function getPixPlaceholder(tipo?: string) {
  if (tipo === 'CpfCnpj') return 'CPF ou CNPJ da chave Pix';
  if (tipo === 'Email') return 'email@exemplo.com';
  if (tipo === 'Telefone') return '(00) 00000-0000';
  return 'Chave aleatória';
}

function toComboOptions(options: SelectOption[], includeEmpty = false): ComboBoxOption[] {
  const normalized = options.map((option) => ({
    label: option.chain ? (
      <>
        {option.label}{' '}
        <span className="text-on-surface-variant/50 text-xs font-normal">{option.chain}</span>
      </>
    ) : option.label,
    displayText: option.label,
    value: String(option.value)
  }));

  return includeEmpty ? [{ label: 'Sem seleção', value: '' }, ...normalized] : normalized;
}



function sectionPlanFor(key: string) {
  const sections: Record<string, Array<{ title: string; eyebrow: string; icon: string; fields: string[] }>> = {
    pessoas: [
      { title: 'Dados da Pessoa', eyebrow: 'Cadastro', icon: 'badge', fields: ['nome', 'tipoPessoa', 'cpfCnpj'] },
      { title: 'Contato', eyebrow: 'Comunicação', icon: 'alternate_email', fields: ['email', 'telefone'] },
      { title: 'Observações', eyebrow: 'Notas', icon: 'notes', fields: ['observacao'] }
    ],
    'formas-pagamento': [
      { title: 'Dados da Forma', eyebrow: 'Cadastro', icon: 'payments', fields: ['nome', 'tipo'] },
      { title: 'Configurações Operacionais', eyebrow: 'Regras', icon: 'tune', fields: ['baixarAutomaticamente', 'ativo'] }
    ],
    'contas-bancarias': [
      {
        title: 'Dados Bancários',
        eyebrow: 'Cadastro',
        icon: 'account_balance',
        fields: ['nome', 'banco', 'agencia', 'numeroConta', 'tipoConta']
      },
      {
        title: 'Saldo e Limites',
        eyebrow: 'Controle',
        icon: 'savings',
        fields: ['saldoInicial', 'dataSaldoInicial', 'limiteCartoesCompartilhado']
      },
      { title: 'Configurações', eyebrow: 'Status', icon: 'toggle_on', fields: ['ativo'] },
      { title: 'Visual', eyebrow: 'Aparência', icon: 'palette', fields: ['icone', 'cor'] }
    ],
    cartoes: [
      { title: 'Dados do Cartão', eyebrow: 'Cadastro', icon: 'credit_card', fields: ['nome', 'bandeira', 'numeroFinal'] },
      {
        title: 'Fechamento e Pagamento',
        eyebrow: 'Ciclo',
        icon: 'event_repeat',
        fields: ['diaFechamentoFatura', 'diaVencimentoFatura', 'contaBancariaPagamentoPadraoId']
      },
      { title: 'Limite e Status', eyebrow: 'Controle', icon: 'credit_score', fields: ['limiteCredito', 'ativo'] },
      { title: 'Visual', eyebrow: 'Aparência', icon: 'palette', fields: ['icone', 'cor'] }
    ],
    'contas-gerenciais': [
      { title: 'Estrutura Gerencial', eyebrow: 'Cadastro', icon: 'account_tree', fields: ['contaPaiId', 'codigo', 'descricao', 'tipo'] },
      {
        title: 'Responsabilidade e Regras',
        eyebrow: 'Governança',
        icon: 'admin_panel_settings',
        fields: ['membroPadraoId', 'contaGerencialContrariaId', 'ehPadraoRecebimentoFaturaCartao', 'ativo']
      }
    ]
  };

  return sections[key] ?? [{ title: 'Dados do Cadastro', eyebrow: 'Cadastro', icon: 'edit_note', fields: [] }];
}

function getSummaryTitle(values: Record<string, unknown>, fallback: string) {
  const candidate = values.nome ?? values.descricao ?? values.banco ?? values.codigo;
  const text = typeof candidate === 'string' ? candidate.trim() : '';
  return text || fallback;
}

function PessoaPixKeysSection({
  control,
  errors
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  control: Control<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  errors: FieldErrors<any>;
}) {
  const { fields, append, remove, update } = useFieldArray({ control, name: 'chavesPix' });
  const chavesPix = (useWatch({ control, name: 'chavesPix' }) as Array<{ tipo?: string; chave?: string; padrao?: boolean }> | undefined) ?? [];
  const erroLista = errors.chavesPix as { message?: string; root?: { message?: string } } | undefined;
  const padraoErro = erroLista?.message ?? erroLista?.root?.message;
  const pixErrors = (errors.chavesPix as Array<{ tipo?: { message?: string }; chave?: { message?: string } }> | undefined) ?? [];

  return (
    <FormSection title="Chaves Pix" eyebrow="Dados bancários" icon={<span className="material-symbols-outlined text-2xl" style={{ fontVariationSettings: "'FILL' 1" }}>key</span>}>
      <div className="space-y-4">
        <p className="text-sm text-on-surface-variant">Cadastre uma ou mais chaves Pix para esta pessoa.</p>
        <p className="text-xs text-on-surface-variant">
          A chave marcada como <strong>Padrão</strong> é a que aparece para copiar na tela de contas a pagar dessa pessoa.
          Com mais de uma chave, escolha qual é a padrão.
        </p>

        {fields.map((item, index) => {
          const tipo = chavesPix[index]?.tipo ?? 'CpfCnpj';
          const mask = getPixMaskKind(tipo);
          const fieldError = pixErrors[index];

          return (
            <div key={item.id} className="space-y-1">
              <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto]">
                <div className="space-y-2">
                  {index === 0 ? <label className={formLabelClass}>Tipo da Chave Pix</label> : null}
                  <Controller
                    control={control}
                    name={`chavesPix.${index}.tipo`}
                    render={({ field }) => (
                      <ComboBox
                        aria-label={`Tipo da chave Pix ${index + 1}`}
                        value={field.value ?? 'CpfCnpj'}
                        onChange={field.onChange}
                        options={pessoaPixTipoOptions}
                      />
                    )}
                  />
                </div>

                <div className="space-y-2">
                  {index === 0 ? <label className={formLabelClass}>Chave Pix</label> : null}
                  <Controller
                    control={control}
                    name={`chavesPix.${index}.chave`}
                    render={({ field }) => (
                      <input
                        value={mask ? applyInputMask(mask, String(field.value ?? '')) : String(field.value ?? '')}
                        onChange={(event) => field.onChange(mask ? extractDigits(event.target.value) : event.target.value)}
                        className={formFieldClass}
                        placeholder={getPixPlaceholder(tipo)}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name={`chavesPix.${index}.padrao`}
                    render={({ field }) => (
                      <label className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                        <input
                          type="radio"
                          name="chavePixPadrao"
                          checked={Boolean(field.value)}
                          aria-label={`Chave Pix ${index + 1} é a padrão`}
                          onChange={() => {
                            chavesPix.forEach((outra, outro) => {
                              if (outro !== index && outra?.padrao) update(outro, { ...outra, padrao: false });
                            });
                            field.onChange(true);
                          }}
                        />
                        Padrão
                        {field.value ? (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Padrão</span>
                        ) : null}
                      </label>
                    )}
                  />
                </div>

                <Button type="button" variant="danger" size="lg" icon={<span className="material-symbols-outlined text-base">delete</span>} onClick={() => remove(index)}>
                  Remover
                </Button>
              </div>

              {(fieldError?.tipo?.message || fieldError?.chave?.message) ? (
                <div className="grid grid-cols-1 gap-x-4 md:grid-cols-[220px_minmax(0,1fr)_auto]">
                  <FieldError message={fieldError?.tipo?.message} />
                  <FieldError message={fieldError?.chave?.message} />
                  <div />
                </div>
              ) : null}
            </div>
          );
        })}

        <Button type="button" variant="secondary" icon={<span className="material-symbols-outlined text-base">add</span>} onClick={() => append({ tipo: 'CpfCnpj', chave: '', padrao: fields.length === 0 })}>
          Adicionar chave Pix
        </Button>
        {padraoErro ? <FieldError message={padraoErro} /> : null}
      </div>
    </FormSection>
  );
}

export function MasterDataFormPage({
  config
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  config: MasterDataModuleConfig<any, any, any, any>;
}) {
  type TPayload = Record<string, unknown>;
  const { id } = useParams();
  const [guardDirty, setGuardDirty] = useState(false);
  const unsavedGuard = useUnsavedChangesGuard(guardDirty);
  const navigate = unsavedGuard.navigate;
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<string>();
  const [submitError, setSubmitError] = useState<string>();
  const [optionsLoadError, setOptionsLoadError] = useState<string>();
  const [loadedOptions, setLoadedOptions] = useState<Record<string, SelectOption[]>>({});
  const [membroModalOpen, setMembroModalOpen] = useState(false);
  const [contaBancariaModalOpen, setContaBancariaModalOpen] = useState(false);
  const [duplicateItems, setDuplicateItems] = useState<Array<{ id: string; nome: string }>>([]);
  const [pendingDuplicatePayload, setPendingDuplicatePayload] = useState<TPayload | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting, isDirty }
  } = useForm<TPayload>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(config.schema as any) as never,
    defaultValues: config.defaultValues as TPayload,
    mode: 'onTouched'
  });
  useEffect(() => {
    setGuardDirty(isDirty);
  }, [isDirty]);

  const watchedValues = useWatch({ control }) as Record<string, unknown>;
  const isContaGerencial = config.key === 'contas-gerenciais';
  const isPessoa = config.key === 'pessoas';
  const contaPaiIdValue = useWatch({ control, name: 'contaPaiId' }) as string | undefined;
  const contaGerencialOptions = isContaGerencial ? loadedOptions['contaPaiId'] ?? [] : [];
  const contaGerencialPaiSelecionada = contaGerencialOptions.find((option) => option.value === contaPaiIdValue);
  const tipoContaGerencialHerdado = getContaGerencialOptionData(contaGerencialPaiSelecionada)?.tipo;

  const dynamicOptionFields = useMemo(
    () => config.fields.filter((f) => f.loadOptionsWith),
    [config.fields]
  );

  // PERF-03: só os campos declarados em `dependsOn` entram na chave (antes o formulário inteiro: uma
  // consulta de 500 contas a cada tecla em qualquer campo).
  const dynamicOptionsDepsJson = useMemo(() => {
    if (dynamicOptionFields.length === 0) return null;
    const deps = dynamicOptionFields.flatMap((f) => f.dependsOn ?? Object.keys(watchedValues));
    return JSON.stringify(Object.fromEntries([...new Set(deps)].sort().map((key) => [key, watchedValues[key]])));
  }, [dynamicOptionFields, watchedValues]);

  useEffect(() => {
    // Cada select carrega por conta própria: uma falha não esvazia os demais e vira aviso (BUG-41).
    let isCancelled = false;
    async function loadOptions() {
      const fields = config.fields.filter((field) => field.loadOptions);
      const results = await Promise.allSettled(fields.map((field) => field.loadOptions!()));
      if (isCancelled) return;
      const entries = results.flatMap((result, index) => (result.status === 'fulfilled' ? [[fields[index].name, result.value] as const] : []));
      setLoadedOptions((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
      setOptionsLoadError(entries.length < fields.length ? OPTIONS_LOAD_ERROR : undefined);
    }

    void loadOptions();
    return () => { isCancelled = true; };
  }, [config.fields]);

  useEffect(() => {
    if (!dynamicOptionsDepsJson) return;
    const currentValues = JSON.parse(dynamicOptionsDepsJson) as Record<string, unknown>;
    let isCancelled = false;
    async function loadDynamicOptions() {
      const results = await Promise.allSettled(dynamicOptionFields.map((f) => f.loadOptionsWith!(currentValues)));
      if (isCancelled) return;
      const entries = results.flatMap((result, index) => (result.status === 'fulfilled' ? [[dynamicOptionFields[index].name, result.value] as const] : []));
      setLoadedOptions((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
      if (entries.length < dynamicOptionFields.length) setOptionsLoadError(OPTIONS_LOAD_ERROR);
    }
    void loadDynamicOptions();
    return () => { isCancelled = true; };
  // dynamicOptionsDepsJson is a stable serialized snapshot of the form values
  }, [dynamicOptionFields, dynamicOptionsDepsJson]);

  useEffect(() => {
    if (!id) {
      reset(config.defaultValues);
      return;
    }

    // Ao trocar de :id, a resposta do cadastro anterior é descartada (BUG-41).
    let isCancelled = false;
    async function loadDetail(currentId: string) {
      setLoading(true);
      setLoadError(undefined);

      try {
        const detail = await config.detail(currentId);
        if (isCancelled) return;
        reset(config.toFormValues(detail));
      } catch (error) {
        if (isCancelled) return;
        setLoadError(error instanceof Error ? error.message : 'Falha ao carregar o cadastro.');
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    void loadDetail(id);
    return () => { isCancelled = true; };
  }, [config, id, reset]);

  useEffect(() => {
    if (isContaGerencial && !id && loadedOptions['contaPaiId']) {
      const nextCode = buildNextContaGerencialCode(loadedOptions['contaPaiId'], contaPaiIdValue);
      if (nextCode) setValue('codigo', nextCode, { shouldValidate: true });
    }
  }, [isContaGerencial, id, contaPaiIdValue, loadedOptions, setValue]);

  useEffect(() => {
    if (!isContaGerencial || !tipoContaGerencialHerdado) return;
    setValue('tipo', tipoContaGerencialHerdado, { shouldValidate: true });
  }, [isContaGerencial, setValue, tipoContaGerencialHerdado]);

  const fieldByName = useMemo(() => new Map(config.fields.map((field) => [field.name, field])), [config.fields]);
  const sections = useMemo(() => {
    const planned = sectionPlanFor(config.key);
    if (planned.length === 1 && planned[0].fields.length === 0) {
      return [{ ...planned[0], fields: config.fields.map((field) => field.name) }];
    }

    const knownFieldNames = new Set(planned.flatMap((section) => section.fields));
    const fallbackFields = config.fields.map((field) => field.name).filter((name) => !knownFieldNames.has(name));

    return planned.concat(
      fallbackFields.length > 0 ? [{ title: 'Dados Complementares', eyebrow: 'Cadastro', icon: 'more_horiz', fields: fallbackFields }] : []
    );
  }, [config.fields, config.key]);

  async function reloadFieldOptions(fieldName: string) {
    const field = config.fields.find((item) => item.name === fieldName);
    if (!field?.loadOptions && !field?.loadOptionsWith) {
      return;
    }

    const options = field.loadOptions
      ? await field.loadOptions()
      : await field.loadOptionsWith!(watchedValues);
    setLoadedOptions((prev) => ({ ...prev, [fieldName]: options }));
  }

  async function doSave(payload: TPayload) {
    setSubmitError(undefined);
    try {
      if (id) await config.update(id, payload);
      else await config.create(payload);
      await queryClient.invalidateQueries({ queryKey: [config.key] });
      navigate(config.routeBase);
    } catch (error) {
      // VALIDATION_ERROR vai para os campos; 409/422/503 e erros sem campo, para o resumo (API-06).
      const result = applyApiErrorToForm(error, setError as never, { fields: config.fields.map((field) => field.name) });
      setSubmitError(result.message);
    }
  }

  async function onSubmit(payload: TPayload) {
    if (!id && config.checkDuplicate) {
      const nome = (payload as Record<string, unknown>)['nome'];
      if (typeof nome === 'string') {
        try {
          const dupes = await config.checkDuplicate(nome, undefined);
          if (dupes) {
            setDuplicateItems(dupes);
            setPendingDuplicatePayload(payload);
            return;
          }
        } catch {
          // se a verificação falhar por problema de rede, prossegue com o save
        }
      }
    }
    await doSave(payload);
  }

  function renderField(field: FormFieldConfig<TPayload>) {
    const fieldError = errors[field.name as keyof typeof errors]?.message as string | undefined;
    const fullWidth = field.kind === 'textarea' || field.kind === 'bank-icon-picker' || field.kind === 'color-picker' || ['nome', 'descricao', 'observacao'].includes(field.name);

    return (
      <div key={field.name} className={`space-y-2 ${fullWidth ? 'md:col-span-2' : ''} ${field.kind === 'switch' ? 'self-end' : ''}`}>
        {field.kind === 'switch' ? null : <label className={formLabelClass}>{field.label}</label>}
        <Controller
          control={control}
          name={field.name as never}
          render={({ field: controlledField }) => {
            if (field.kind === 'text') {
              if (isContaGerencial && field.name === 'codigo') {
                return <ReadonlyField>{String(controlledField.value ?? '') || 'Gerado automaticamente'}</ReadonlyField>;
              }

              return (
                <input
                  {...controlledField}
                  inputMode={config.key === 'cartoes' && field.name === 'numeroFinal' ? 'numeric' : undefined}
                  maxLength={config.key === 'cartoes' && field.name === 'numeroFinal' ? 4 : undefined}
                  onKeyDown={config.key === 'cartoes' && field.name === 'numeroFinal' ? preventScientificNotation : undefined}
                  onPaste={config.key === 'cartoes' && field.name === 'numeroFinal' ? handleIntegerPaste : undefined}
                  value={
                    field.mask
                      ? applyInputMask(field.mask, String(controlledField.value ?? ''))
                      : String(controlledField.value ?? '')
                  }
                  onChange={(event) => {
                    if (config.key === 'cartoes' && field.name === 'numeroFinal') {
                      controlledField.onChange(keepOnlyDigits(event.target.value).slice(0, 4));
                      return;
                    }

                    controlledField.onChange(field.mask ? extractDigits(event.target.value) : event.target.value);
                  }}
                  className={formFieldClass}
                  placeholder={field.placeholder}
                />
              );
            }

            if (field.kind === 'textarea') {
              return (
                <textarea
                  {...controlledField}
                  value={String(controlledField.value ?? '')}
                  rows={4}
                  className={formTextAreaClass}
                  placeholder={field.placeholder}
                />
              );
            }

            if (field.kind === 'select') {
              if (isContaGerencial && field.name === 'tipo' && tipoContaGerencialHerdado) {
                return <ReadonlyField>{tipoContaGerencialHerdado}</ReadonlyField>;
              }

              return (
                <ComboBox
                  aria-label={field.label}
                  value={controlledField.value === undefined || controlledField.value === null ? '' : String(controlledField.value)}
                  options={toComboOptions(
                    buildFieldOptions(field as FormFieldConfig<Record<string, unknown>>, loadedOptions),
                    // ARQ-04: o próprio campo declara se é opcional (antes uma lista fixa de nomes).
                    !!field.nullable
                  )}
                  placeholder={field.placeholder ?? 'Selecione...'}
                  onChange={(value) => controlledField.onChange(value)}
                  onAddNew={
                    (isContaGerencial && field.name === 'membroPadraoId') ? () => setMembroModalOpen(true) :
                    (config.key === 'cartoes' && field.name === 'contaBancariaPagamentoPadraoId') ? () => setContaBancariaModalOpen(true) :
                    undefined
                  }
                  addNewLabel={
                    (isContaGerencial && field.name === 'membroPadraoId') ? 'Criar membro' :
                    (config.key === 'cartoes' && field.name === 'contaBancariaPagamentoPadraoId') ? 'Nova conta bancária' :
                    undefined
                  }
                />
              );
            }

            if (field.kind === 'switch') {
              return (
                <ToggleField
                  checked={Boolean(controlledField.value)}
                  onChange={controlledField.onChange}
                  label={field.label}
                />
              );
            }

            if (field.kind === 'number') {
              if (field.numberFormat === 'currency') {
                return (
                  <CurrencyInput
                    value={typeof controlledField.value === 'number' ? controlledField.value : field.name === 'limiteCartoesCompartilhado' || field.name === 'limiteCredito' ? 0 : null}
                    onChange={(value) => controlledField.onChange(value ?? (field.nullable ? null : 0))}
                    allowNegative={field.allowNegative}
                    aria-label={field.label}
                    className={formFieldClass}
                  />
                );
              }

              return (
                <input
                  inputMode="numeric"
                  value={typeof controlledField.value === 'number' ? String(controlledField.value) : ''}
                  onKeyDown={preventScientificNotation}
                  onPaste={handleIntegerPaste}
                  onChange={(event) => controlledField.onChange(parseIntegerInput(event.target.value, field.nullable))}
                  className={formFieldClass}
                  aria-label={field.label}
                />
              );
            }

            if (field.kind === 'date') {
              return (
                <DateInput
                  ariaLabel={field.label}
                  value={String(controlledField.value ?? '')}
                  onChange={(value) => controlledField.onChange(value)}
                />
              );
            }

            if (field.kind === 'bank-icon-picker') {
              return (
                <BankIconPicker
                  value={controlledField.value as string | null | undefined}
                  onChange={(next) => controlledField.onChange(next || null)}
                />
              );
            }

            if (field.kind === 'color-picker') {
              return (
                <ColorPicker
                  value={controlledField.value as string | null | undefined}
                  onChange={(next) => controlledField.onChange(next || null)}
                />
              );
            }

            return <></>;
          }}
        />
        <FieldError message={fieldError} />
      </div>
    );
  }

  if (loading) return <PageState state="loading" title="Carregando cadastro..." />;
  if (loadError) return <PageState state="error" title="Falha ao carregar cadastro" subtitle={loadError} />;

  const summaryTitle = getSummaryTitle(watchedValues, id ? config.singularTitle : config.createLabel ?? 'Novo cadastro');
  const ativoValue = typeof watchedValues.ativo === 'boolean' ? (watchedValues.ativo ? 'Ativo' : 'Inativo') : 'Pronto';

  return (
    <>
      <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
        {optionsLoadError ? (
          <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm font-medium text-on-surface">
            {optionsLoadError}
          </div>
        ) : null}
        {unsavedGuard.dialog}
        <form onSubmit={handleSubmit(onSubmit)} {...unsavedGuard.formProps} className="grid grid-cols-1 gap-8 pb-24 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          {sections.map((section) => {
            const fields = section.fields.map((fieldName) => fieldByName.get(fieldName)).filter((field): field is FormFieldConfig<TPayload> => Boolean(field));
            if (fields.length === 0) return null;

            return (
              <FormSection
                key={section.title}
                title={section.title}
                eyebrow={section.eyebrow}
                icon={<span className="material-symbols-outlined text-2xl">{section.icon}</span>}
              >
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">{fields.map(renderField)}</div>
              </FormSection>
            );
          })}

          {isPessoa ? <PessoaPixKeysSection control={control} errors={errors} /> : null}
        </div>

        <div className="space-y-8 lg:col-span-5">
          <FormActionPanel
            title="Pronto para salvar?"
            eyebrow="Resumo do Cadastro"
            submitLabel={id ? 'Atualizar Cadastro' : 'Confirmar Cadastro'}
            submitDisabled={isSubmitting}
            submitting={isSubmitting}
            error={submitError}
            onCancel={() => navigate(config.routeBase)}
            items={[
              { label: 'Cadastro', value: summaryTitle },
              { label: 'Tipo', value: config.singularTitle },
              { label: 'Modo', value: id ? 'Edição' : 'Novo cadastro' },
              { label: 'Status', value: ativoValue, accent: ativoValue === 'Ativo' }
            ]}
          />
          {id ? <HistoricoAuditoria tipo={config.routeBase.replace(/^\//, '') as TipoEntidadeAuditoria} id={id} /> : null}
        </div>
        </form>
      </div>

      <QuickAddPessoaModal
        open={membroModalOpen}
        onClose={() => setMembroModalOpen(false)}
        onSuccess={(newId) => {
          void reloadFieldOptions('membroPadraoId').then(() => setValue('membroPadraoId', newId, { shouldValidate: true }));
        }}
      />

      <QuickAddContaBancariaModal
        open={contaBancariaModalOpen}
        onClose={() => setContaBancariaModalOpen(false)}
        onSuccess={(id) => {
          void reloadFieldOptions('contaBancariaPagamentoPadraoId').then(() =>
            setValue('contaBancariaPagamentoPadraoId', id, { shouldValidate: true })
          );
        }}
      />

      {duplicateItems.length > 0 && pendingDuplicatePayload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dup-dialog-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-on-surface/10 bg-surface-container p-6 shadow-2xl">
            <div className="mb-4 flex items-start gap-3">
              <span className="material-symbols-outlined text-2xl text-warning" aria-hidden="true">warning</span>
              <div>
                <h2 id="dup-dialog-title" className="text-sm font-semibold text-on-surface">
                  Pessoa já cadastrada
                </h2>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Já existe{duplicateItems.length > 1 ? 'm' : ''} {duplicateItems.length} pessoa{duplicateItems.length > 1 ? 's' : ''} com esse nome:
                </p>
              </div>
            </div>
            <ul className="mb-5 space-y-1">
              {duplicateItems.map((item) => (
                <li key={item.id} className="truncate rounded-lg bg-on-surface/5 px-3 py-1.5 text-xs font-medium text-on-surface">
                  {item.nome}
                </li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setDuplicateItems([]); setPendingDuplicatePayload(null); }}
                className="rounded-xl px-4 py-2 text-xs font-medium text-on-surface-variant ring-1 ring-on-surface/10 transition-colors hover:bg-on-surface/5"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload = pendingDuplicatePayload;
                  setDuplicateItems([]);
                  setPendingDuplicatePayload(null);
                  void doSave(payload);
                }}
                className="rounded-xl bg-warning/20 px-4 py-2 text-xs font-medium text-warning ring-1 ring-warning/30 transition-colors hover:bg-warning/30"
              >
                Cadastrar mesmo assim
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
