import { Upload } from 'antd';
import { ComboBox } from '../../components/forms/ComboBox';
import { Button } from '../../components/ui/Button';
import { formLabelClass } from '../../components/forms/FormPrimitives';
import { AppDataTable } from '../../components/data/AppDataTable';
import { notify } from '../../store/notification-store';
import { formatCurrencyBRL } from '../../shared/currency';
import { QuickAddCartaoModal } from '../cadastros/quick-add/QuickAddCartaoModal';
import { QuickAddPessoaModal } from '../cadastros/quick-add/QuickAddPessoaModal';
import { useImportarFatura } from './useImportarFatura';

const { Dragger } = Upload;

export function ImportarFaturaPage() {
  const {
    cartaoId, cartaoOptions, handleCartaoChange, handleCartaoSuccess,
    recebedorPadraoId, setRecebedorPadraoId, pessoaOptions, handlePessoaSuccess,
    quickAddCartaoOpen, setQuickAddCartaoOpen, quickAddPessoaOpen, setQuickAddPessoaOpen,
    arquivo, preview, avisoFormato, errorMsg, resultado,
    loadingPreview, loadingCategorizacao, loadingConfirmar,
    itensSelecionadosCount, totalSelecionado, configCompleta,
    columns, tableRef,
    handleUpload, handleConfirmar, selecionarNovos, limparSelecao,
  } = useImportarFatura({ ativo: true, onAviso: (mensagem) => notify('warning', mensagem) });

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <p className="text-sm text-on-surface-variant">
        Importa CSV, PDF ou OFX de cartão de crédito. A IA categoriza automaticamente cada transação.
      </p>

      {/* Configuração */}
      <div className="bg-surface-container-low border border-white/5 rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>settings</span>
          </div>
          <span className="font-bold text-on-surface">1. Configuração</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className={formLabelClass}>
              Cartão <span className="text-error">*</span>
            </label>
            <ComboBox
              aria-label="Cartão"
              value={cartaoId || null}
              onChange={handleCartaoChange}
              options={cartaoOptions}
              placeholder="Selecione o cartão..."
              onAddNew={() => setQuickAddCartaoOpen(true)}
              addNewLabel="Novo cartão"
            />
          </div>

          <div className="space-y-2">
            <label className={formLabelClass}>
              Recebedor padrão <span className="text-error">*</span>
            </label>
            <ComboBox
              aria-label="Recebedor padrão"
              value={recebedorPadraoId || null}
              onChange={setRecebedorPadraoId}
              options={pessoaOptions}
              placeholder="Fornecedor / loja padrão..."
              onAddNew={() => setQuickAddPessoaOpen(true)}
              addNewLabel="Nova pessoa"
            />
          </div>
        </div>
      </div>

      {/* Upload */}
      <div className="bg-surface-container-low border border-white/5 rounded-3xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>upload_file</span>
          </div>
          <span className="font-bold text-on-surface">2. Arquivo da fatura</span>
        </div>

        <Dragger
          accept=".pdf,.csv,.txt,.ofx"
          multiple={false}
          beforeUpload={handleUpload}
          showUploadList={false}
          disabled={!cartaoId || loadingPreview}
        >
          <p className="ant-upload-drag-icon"><span className="material-symbols-outlined text-5xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>inbox</span></p>
          <p className="ant-upload-text">
            {arquivo ? arquivo.name : 'Clique ou arraste a fatura aqui'}
          </p>
          <p className="ant-upload-hint">
            Aceita PDF, CSV e OFX — Nubank, Bradesco, Itaú, Inter, Santander e outros.
            {!cartaoId && <strong> Selecione o cartão primeiro.</strong>}
          </p>
        </Dragger>

        {loadingPreview && (
          <div className="mt-4 flex items-center justify-center gap-2 text-sm text-on-surface-variant">
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            Lendo arquivo e extraindo transações...
          </div>
        )}

        {avisoFormato && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-300">
            <span className="material-symbols-outlined text-base mt-0.5 shrink-0">warning</span>
            {avisoFormato}
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
            <span className="material-symbols-outlined text-base mt-0.5 shrink-0">error</span>
            {errorMsg}
          </div>
        )}
      </div>

      {/* Preview */}
      {preview && (
        <div ref={tableRef} className="bg-surface-container-low border border-white/5 rounded-3xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>fact_check</span>
              </div>
              <span className="font-bold text-on-surface">3. Revisar e confirmar</span>
              {loadingCategorizacao && (
                <span className="flex items-center gap-1.5 text-xs text-primary">
                  <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  IA categorizando...
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={selecionarNovos}
              >
                Selecionar novos
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={limparSelecao}
              >
                Limpar
              </Button>
            </div>
          </div>

          <AppDataTable
            dataSource={preview}
            columns={columns}
            rowKey="chaveImportacao"
            size="small"
            pagination={false}
          />

          <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-white/5 bg-surface-container px-4 py-3 text-sm font-bold text-on-surface sm:flex-row sm:items-center sm:justify-between">
            <span>{itensSelecionadosCount} item(ns) selecionado(s)</span>
            <span>{formatCurrencyBRL(totalSelecionado)}</span>
          </div>

          <div className="mt-4 flex justify-end">
            <Button
              type="button"
              size="lg"
              loading={loadingConfirmar}
              disabled={!configCompleta || itensSelecionadosCount === 0}
              onClick={() => void handleConfirmar()}
            >
              Importar {itensSelecionadosCount > 0 ? `${itensSelecionadosCount} lançamento(s)` : ''}
            </Button>
          </div>
        </div>
      )}

      {/* Resultado */}
      {resultado && (
        <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 px-5 py-4 text-sm text-on-surface">
          <span className="material-symbols-outlined text-xl text-primary shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
          <div>
            <p className="font-bold text-primary">Importação concluída</p>
            <p className="text-on-surface-variant mt-0.5">
              {resultado.criadas} lançamento(s) criado(s){resultado.duplicadas > 0 ? `, ${resultado.duplicadas} ignorado(s) por duplicidade` : ''}.
              Os lançamentos foram adicionados como contas a pagar.
            </p>
          </div>
        </div>
      )}

      <QuickAddCartaoModal
        open={quickAddCartaoOpen}
        onClose={() => setQuickAddCartaoOpen(false)}
        onSuccess={handleCartaoSuccess}
      />

      <QuickAddPessoaModal
        open={quickAddPessoaOpen}
        onClose={() => setQuickAddPessoaOpen(false)}
        onSuccess={handlePessoaSuccess}
        defaultRole="recebedor"
      />
    </div>
  );
}
