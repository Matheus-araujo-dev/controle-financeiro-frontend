import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { QuickAddModal } from '../cadastros/quick-add/QuickAddModal';
import { ComboBox } from '../../components/forms/ComboBox';
import { formFieldClass, formLabelClass } from '../../components/forms/FormPrimitives';
import { cadastrosApi } from '../../services/http/cadastros-api';
import { conciliacoesApi } from '../../services/http/conciliacoes-api';
import { getApiErrorMessage } from '../../services/http/api-error';
import { notify } from '../../store/notification-store';
import { loadAllPages } from '../../shared/load-all-pages';
import { pluralize } from '../../shared/format';

const { Dragger } = Upload;

type Props = {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
};

export function NovaConciliacaoModal({ open, onClose, onSuccess }: Props) {
  const queryClient = useQueryClient();
  const [contaBancariaId, setContaBancariaId] = useState('');
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (open) {
      setContaBancariaId('');
      setArquivo(null);
      setError(undefined);
    }
  }, [open]);

  const { data: contasData } = useQuery({
    queryKey: ['contas-bancarias-combo'],
    queryFn: () => loadAllPages((page) => cadastrosApi.contasBancarias.listar({ page, pageSize: 200, search: '', ativo: true })),
    enabled: open,
    staleTime: 60_000
  });

  const contaOptions = (contasData?.items ?? []).map((c) => ({
    value: c.id,
    label: `${c.nome} — ${c.banco}`
  }));

  const mutation = useMutation({
    mutationFn: () => {
      if (!arquivo) throw new Error('Selecione um arquivo.');
      return conciliacoesApi.criar(contaBancariaId, arquivo);
    },
    onSuccess: (conciliacao) => {
      queryClient.invalidateQueries({ queryKey: ['conciliacoes'] });
      // LOG-09: o backend descarta linhas que não consegue ler e diz quantas na resposta da importação.
      const ignoradas = conciliacao.linhasIgnoradas;
      if (ignoradas > 0) {
        notify(
          'warning',
          `Extrato importado com ${pluralize(ignoradas, 'linha ignorada', 'linhas ignoradas')}`,
          `${ignoradas === 1 ? 'Uma linha do arquivo ficou' : `${ignoradas} linhas do arquivo ficaram`} de fora por estar sem data ou valor legível. Confira o extrato no banco.`
        );
      } else {
        notify('success', 'Conciliação criada');
      }
      onSuccess();
    },
    onError: (err: Error) => {
      // A recusa do servidor (arquivo inválido, extrato com mais de 5.000 linhas) aparece com o texto dele.
      setError(getApiErrorMessage(err));
    }
  });

  function handleSubmit() {
    if (!contaBancariaId) {
      setError('Selecione a conta bancária.');
      return;
    }
    if (!arquivo) {
      setError('Selecione um arquivo (.ofx ou .csv).');
      return;
    }
    setError(undefined);
    mutation.mutate();
  }

  return (
    <QuickAddModal
      open={open}
      title="Nova conciliação"
      icon="account_balance"
      submitLabel="Importar extrato"
      error={error}
      loading={mutation.isPending}
      submitDisabled={!contaBancariaId || !arquivo}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <div className={formFieldClass}>
        <label className={formLabelClass}>Conta bancária</label>
        <ComboBox
          aria-label="Conta bancária"
          value={contaBancariaId}
          options={contaOptions}
          placeholder="Selecione a conta"
          onChange={setContaBancariaId}
        />
      </div>

      <div className={formFieldClass}>
        <label className={formLabelClass}>Arquivo do extrato</label>
        <Dragger
          accept=".ofx,.csv"
          maxCount={1}
          beforeUpload={(file) => {
            setArquivo(file);
            return false;
          }}
          onRemove={() => setArquivo(null)}
          fileList={arquivo ? [{ uid: '-1', name: arquivo.name, status: 'done' }] : []}
        >
          <p className="text-3xl text-on-surface-variant">
            <InboxOutlined />
          </p>
          <p className="text-sm text-on-surface-variant">
            Toque ou arraste o arquivo OFX ou CSV do extrato bancário
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">Até 5.000 lançamentos por arquivo. Extratos maiores: importe um período por vez.</p>
        </Dragger>
      </div>
    </QuickAddModal>
  );
}