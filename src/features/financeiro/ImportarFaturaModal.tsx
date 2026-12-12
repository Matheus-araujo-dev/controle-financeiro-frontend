import { Modal } from 'antd';
import { Upload } from 'antd';
import { ComboBox } from '../../components/forms/ComboBox';
import { Button } from '../../components/ui/Button';
import { formLabelClass } from '../../components/forms/FormPrimitives';
import { AppDataTable } from '../../components/data/AppDataTable';
import { formatCurrencyBRL } from '../../shared/currency';
import { QuickAddCartaoModal } from '../cadastros/quick-add/QuickAddCartaoModal';
import { QuickAddPessoaModal } from '../cadastros/quick-add/QuickAddPessoaModal';
import { useImportarFatura } from './useImportarFatura';

const { Dragger } = Upload;

interface ImportarFaturaModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialCartaoId?: string;
}

export function ImportarFaturaModal({ open, onClose, onSuccess, initialCartaoId }: ImportarFaturaModalProps) {
  const {
    cartaoId, cartaoOptions, handleCartaoChange, handleCartaoSuccess,
    recebedorPadraoId, setRecebedorPadraoId, pessoaOptions, handlePessoaSuccess,
    quickAddCartaoOpen, setQuickAddCartaoOpen, quickAddPessoaOpen, setQuickAddPessoaOpen,
    arquivo, preview, avisoFormato, errorMsg, resultado,
    loadingPreview, loadingCategorizacao, loadingConfirmar,
    itensSelecionadosCount, totalSelecionado, configCompleta,
    columns, tableRef,
    handleUpload, handleConfirmar, selecionarNovos, limparSelecao, resetState,
  } = useImportarFatura({ ativo: open, initialCartaoId, onSuccess });

  function handleClose() {
    resetState();
    onClose();
  }

  const isWide = !!preview && preview.length > 0;

  return (
    <>
      <Modal
        open={open}
        onCancel={handleClose}
        title={
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <span className="material-symbols-outlined text-base" style={{ fontVariationSettings: "'FILL' 1" }}>upload_file</span>
            </div>
            <span className="font-bold text-on-surface">Importar Fatura</span>
          </div>
        }
        footer={null}
        width={isWide ? 900 : 520}
        destroyOnHidden
      >
        <div className="space-y-5 pt-2">

          {/* Configuração: cartão + recebedor */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

          {/* Upload */}
          <Dragger
            accept=".pdf,.csv,.txt,.ofx"
            multiple={false}
            beforeUpload={handleUpload}
            showUploadList={false}
            disabled={!cartaoId || loadingPreview}
          >
            <p className="ant-upload-drag-icon">
              <span className="material-symbols-outlined text-5xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>inbox</span>
            </p>
            <p className="ant-upload-text">
              {arquivo ? arquivo.name : 'Clique ou arraste a fatura aqui'}
            </p>
            <p className="ant-upload-hint">
              PDF, CSV ou OFX — Nubank, Bradesco, Itaú, Inter, Santander e outros.
              {!cartaoId && <strong> Selecione o cartão primeiro.</strong>}
            </p>
          </Dragger>

          {loadingPreview && (
            <div className="flex items-center justify-center gap-2 py-2 text-sm text-on-surface-variant">
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              Lendo arquivo e extraindo transações...
            </div>
          )}

          {avisoFormato && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3 text-sm text-amber-300">
              <span className="material-symbols-outlined text-base mt-0.5 shrink-0">warning</span>
              {avisoFormato}
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-error/20 bg-error/5 px-4 py-3 text-sm text-error">
              <span className="material-symbols-outlined text-base mt-0.5 shrink-0">error</span>
              {errorMsg}
            </div>
          )}

          {/* Preview */}
          {preview && preview.length > 0 && (
            <div ref={tableRef} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-on-surface">Revisar transações</span>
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

              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-surface-container px-4 py-2 text-sm font-bold text-on-surface">
                <span>{itensSelecionadosCount} item(ns) selecionado(s)</span>
                <span>{formatCurrencyBRL(totalSelecionado)}</span>
              </div>
            </div>
          )}

          {/* Resultado */}
          {resultado && (
            <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-on-surface">
              <span className="material-symbols-outlined text-xl text-primary shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
              <p>
                <span className="font-bold text-primary">Importação concluída — </span>
                {resultado.criadas} lançamento(s) criado(s){resultado.duplicadas > 0 ? `, ${resultado.duplicadas} ignorado(s) por duplicidade` : ''}.
              </p>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 border-t border-white/5 pt-4">
            <Button type="button" variant="secondary" size="md" onClick={handleClose}>
              Fechar
            </Button>
            {preview && preview.length > 0 && !resultado && (
              <Button
                type="button"
                loading={loadingConfirmar}
                disabled={!configCompleta || itensSelecionadosCount === 0}
                size="md"
                onClick={() => void handleConfirmar()}
              >
                Importar {itensSelecionadosCount > 0 ? `${itensSelecionadosCount} lançamento(s)` : ''}
              </Button>
            )}
          </div>
        </div>
      </Modal>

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
    </>
  );
}
