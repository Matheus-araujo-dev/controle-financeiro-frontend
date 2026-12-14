import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Alert, Card, Divider, Form, Input, InputNumber, Popconfirm, Spin, Switch, Tag, Typography } from 'antd';
import { MobileOutlined, CheckCircleOutlined, ClockCircleOutlined, DisconnectOutlined, BellOutlined, WhatsAppOutlined, QrcodeOutlined, ReloadOutlined } from '@ant-design/icons';
import { agenteApi, type WhatsappAlertasResponse, type WhatsappStatusResponse } from '../../services/http/agente-api';
import { getApiErrorMessage, getApiFieldErrors } from '../../services/http/api-error';
import { useAuthStore } from '../../store/auth-store';
import { mascararTelefone, somenteDigitosTelefone } from './telefone';
import { notify } from '../../store/notification-store';
import { Button } from '../../components/ui/Button';

const { Title, Text, Paragraph } = Typography;

const PAPEL_ADMINISTRADOR = 'Administrador';
const VALIDADE_CODIGO_MINUTOS = 15;
const TENTATIVAS_CODIGO = 5;
const ESPERA_NOVO_CODIGO_SEGUNDOS = 60;
const PLACEHOLDER_TELEFONE = '+55 (31) 99999-8888';
const MENSAGEM_AGUARDE_NOVO_CODIGO = 'Aguarde um minuto antes de pedir um novo código.';

type VinculoQueryData = {
  status: WhatsappStatusResponse | null;
  alertas: WhatsappAlertasResponse | null;
  statusError: string | null;
};

function httpStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}

function SomenteAdministradoresPareiam() {
  return (
    <Alert
      type="info"
      showIcon
      title="Pareamento do bot"
      description="Somente administradores podem parear o WhatsApp do bot. Você ainda pode vincular o seu número abaixo."
    />
  );
}

function WhatsappQrSection() {
  const { data, error, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['whatsapp', 'qr'],
    queryFn: () => agenteApi.obterQrWhatsapp(),
    // 403 (sem permissão) e 429 (limite de requisições) não melhoram repetindo.
    retry: (failureCount, err) => {
      const status = httpStatus(err);
      return status !== 403 && status !== 429 && failureCount < 1;
    },
    refetchOnWindowFocus: false,
    refetchInterval: (query) => {
      if (query.state.status === 'error') return false;
      const status = query.state.data?.status;
      if (status === 'qr') return 5_000;
      if (status === 'disconnected') return 10_000;
      return false;
    },
    staleTime: 3_000,
  });

  if (isLoading) {
    return (
      <Card className="bg-surface-container border-outline-variant">
        <div className="flex justify-center py-8">
          <Spin size="large" />
        </div>
      </Card>
    );
  }

  const erroStatus = error ? httpStatus(error) : undefined;

  if (erroStatus === 403) {
    return <SomenteAdministradoresPareiam />;
  }

  if (error) {
    return (
      <Alert
        type="warning"
        showIcon
        title={erroStatus === 429 ? 'Muitas consultas ao pareamento' : 'WhatsApp indisponível'}
        description={
          erroStatus === 429
            ? 'Muitas consultas em pouco tempo. Aguarde um instante antes de tentar de novo.'
            : 'Não foi possível conectar ao WhatsApp agora. Tente novamente em instantes.'
        }
        action={
          <Button size="sm" onClick={() => refetch()} loading={isFetching} icon={<ReloadOutlined />}>
            Tentar novamente
          </Button>
        }
      />
    );
  }

  if (data?.status === 'connected') {
    return (
      <Card className="bg-surface-container border-outline-variant" size="small">
        <div className="flex items-center gap-2">
          <CheckCircleOutlined className="text-primary text-xl" />
          <div>
            <Text className="text-on-surface font-medium">WhatsApp Bridge conectado</Text>
            <div>
              <Text className="text-xs text-on-surface-variant">
                O bot está online e pronto para receber mensagens.
              </Text>
            </div>
          </div>
          <Tag color="success" className="ml-auto">Online</Tag>
        </div>
      </Card>
    );
  }

  if (data?.status === 'error') {
    return (
      <Alert
        type="warning"
        showIcon
        title="WhatsApp indisponível"
        description="Não foi possível conectar ao WhatsApp agora. Tente novamente em instantes."
        action={
          <Button size="sm" onClick={() => refetch()} loading={isFetching} icon={<ReloadOutlined />}>
            Tentar novamente
          </Button>
        }
      />
    );
  }

  return (
    <Card className="bg-surface-container border-outline-variant">
      <div className="text-center space-y-4">
        <div className="flex items-center justify-center gap-2">
          <QrcodeOutlined className="text-primary text-2xl" />
          <Title level={5} className="!mb-0 !text-on-surface">
            Parear WhatsApp
          </Title>
        </div>

        <Paragraph className="text-on-surface-variant !mb-0">
          Escaneie o QR code abaixo com o WhatsApp do celular para conectar o bot.
        </Paragraph>

        {data?.qr ? (
          <div className="flex justify-center">
            <img
              src={data.qr}
              alt="QR Code do WhatsApp"
              className="rounded-lg border border-outline-variant"
              style={{ width: 300, height: 300 }}
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 py-4">
            <Spin />
            <Text className="text-on-surface-variant text-sm">
              Aguardando QR code do bridge...
            </Text>
          </div>
        )}

        <div className="flex justify-center">
          <Button size="sm" onClick={() => refetch()} loading={isFetching} icon={<ReloadOutlined />}>
            Atualizar QR
          </Button>
        </div>

        <Alert
          type="info"
          showIcon
          title="Como parear"
          description={
            <ol className="list-decimal list-inside text-sm space-y-1 mt-1">
              <li>Abra o WhatsApp no celular.</li>
              <li>Toque em <strong>Configurações → Aparelhos conectados → Conectar aparelho</strong>.</li>
              <li>Aponte a câmera para o QR code acima.</li>
            </ol>
          }
        />
      </div>
    </Card>
  );
}

export function WhatsappVinculoPage() {
  const queryClient = useQueryClient();
  const papel = useAuthStore((state) => state.currentUser?.workspace?.papel ?? state.currentUser?.familia?.papel);
  // Papel desconhecido (sessão sem espaço carregado): deixa a API decidir e trata o 403.
  const podeParear = !papel || papel === PAPEL_ADMINISTRADOR;
  const [salvando, setSalvando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [salvandoAlertas, setSalvandoAlertas] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Contagem regressiva do reenvio: o servidor recusa um novo código antes de 1 minuto.
  const [esperaReenvio, setEsperaReenvio] = useState(0);
  useEffect(() => {
    if (esperaReenvio <= 0) return undefined;
    const timer = setTimeout(() => setEsperaReenvio((atual) => Math.max(0, atual - 1)), 1000);
    return () => clearTimeout(timer);
  }, [esperaReenvio]);
  const [form] = Form.useForm<{ telefone: string }>();
  const [formAlertas] = Form.useForm<WhatsappAlertasResponse>();
  const hasInitializedForms = useRef(false);

  const { data: queryData, isLoading, refetch } = useQuery({
    queryKey: ['whatsapp', 'vinculo'],
    queryFn: async (): Promise<VinculoQueryData> => {
      const [s, al] = await Promise.allSettled([
        agenteApi.obterStatusWhatsapp(),
        agenteApi.obterAlertasWhatsapp()
      ]);
      return {
        status: s.status === 'fulfilled' ? s.value : null,
        alertas: al.status === 'fulfilled' ? al.value : null,
        statusError: s.status === 'rejected' ? getApiErrorMessage(s.reason) : null
      };
    },
    staleTime: 60_000,
    // A confirmação acontece fora do app (resposta no WhatsApp): ao voltar para a
    // janela com verificação pendente, confere de novo. Sem polling.
    refetchOnWindowFocus: (query) => (query.state.data?.status?.verificacaoPendente ? 'always' : false)
  });

  const status = queryData?.status ?? null;
  const alertas = queryData?.alertas ?? null;
  const pendente = !status?.ativo && Boolean(status?.verificacaoPendente) && Boolean(status?.telefone);

  const aplicarStatus = (res: WhatsappStatusResponse) =>
    queryClient.setQueryData<VinculoQueryData>(['whatsapp', 'vinculo'], (old) => ({
      alertas: old?.alertas ?? null,
      statusError: null,
      status: res
    }));

  useEffect(() => {
    if (!queryData || hasInitializedForms.current) return;
    if (queryData.status?.telefone) form.setFieldValue('telefone', mascararTelefone(queryData.status.telefone));
    if (queryData.alertas) formAlertas.setFieldsValue(queryData.alertas);
    if (queryData.statusError) setErro(queryData.statusError);
    hasInitializedForms.current = true;
  }, [queryData, form, formAlertas]);

  const salvar = async (values: { telefone: string }) => {
    setSalvando(true);
    setErro(null);
    try {
      const res = await agenteApi.registrarWhatsapp({ telefone: somenteDigitosTelefone(values.telefone) });
      aplicarStatus(res);
      if (!res.ativo) setEsperaReenvio(ESPERA_NOVO_CODIGO_SEGUNDOS);
      if (res.ativo) {
        notify('success', 'Este número já está vinculado.');
      } else {
        notify('success', 'Enviamos um código para o número informado. Responda o código na conversa com o bot para ativar o vínculo.');
      }
    } catch (err) {
      setErro(getApiFieldErrors(err).telefone?.[0] ?? getApiErrorMessage(err));
    } finally {
      setSalvando(false);
    }
  };

  const reenviarCodigo = async () => {
    if (!status?.telefone) return;
    setReenviando(true);
    setErro(null);
    try {
      const res = await agenteApi.registrarWhatsapp({ telefone: status.telefone });
      aplicarStatus(res);
      setEsperaReenvio(ESPERA_NOVO_CODIGO_SEGUNDOS);
      notify('success', 'Enviamos um novo código para o seu WhatsApp.');
    } catch (err) {
      // O backend recusa com 400 um novo código pedido menos de 1 minuto depois do anterior.
      const mensagemCampo = getApiFieldErrors(err).telefone?.[0];
      // Prefere a mensagem do servidor; nem todo 400 é "aguarde um minuto" (R2-FE-57).
      const mensagemServidor = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      setErro(
        mensagemCampo ??
          (typeof mensagemServidor === 'string' && mensagemServidor.trim()
            ? mensagemServidor
            : httpStatus(err) === 400
              ? MENSAGEM_AGUARDE_NOVO_CODIGO
              : getApiErrorMessage(err))
      );
    } finally {
      setReenviando(false);
    }
  };

  const conferirConfirmacao = async () => {
    setConferindo(true);
    setErro(null);
    try {
      const { data: atual } = await refetch();
      if (atual?.status?.ativo) {
        notify('success', 'WhatsApp confirmado. O vínculo está ativo.');
      } else if (atual?.statusError) {
        setErro(atual.statusError);
      } else {
        notify('info', 'Ainda não recebemos a sua resposta com o código. Confira a conversa com o bot no WhatsApp.');
      }
    } finally {
      setConferindo(false);
    }
  };

  const desativar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await agenteApi.desativarWhatsapp();
      aplicarStatus({ telefone: null, ativo: false, verificadoEm: null, verificacaoPendente: false });
      form.resetFields();
      notify('success', 'WhatsApp desvinculado.');
    } catch (err) {
      setErro(getApiErrorMessage(err));
    } finally {
      setSalvando(false);
    }
  };

  const salvarAlertas = async (values: WhatsappAlertasResponse) => {
    setSalvandoAlertas(true);
    try {
      const res = await agenteApi.salvarAlertasWhatsapp(values);
      queryClient.setQueryData<VinculoQueryData>(['whatsapp', 'vinculo'], (old) => ({
        status: old?.status ?? null,
        statusError: old?.statusError ?? null,
        alertas: res
      }));
      formAlertas.setFieldsValue(res);
      notify('success', 'Configurações de alertas salvas.');
    } catch (err) {
      notify('error', getApiErrorMessage(err));
    } finally {
      setSalvandoAlertas(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* ── Conexão do Bridge ─────────────────────────────────────── */}
      {podeParear ? <WhatsappQrSection /> : <SomenteAdministradoresPareiam />}

      <Divider className="border-outline-variant" />

      {/* ── Vínculo ───────────────────────────────────────────────── */}
      <p className="text-sm text-on-surface-variant">
        Registre seu número de WhatsApp para usar o assistente financeiro diretamente no app. Mensagens enviadas para o
        número configurado serão respondidas pelo agente.
      </p>

      {status?.ativo && status.telefone && (
        <Card className="bg-surface-container border-outline-variant" size="small">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircleOutlined className="text-primary" />
              <div>
                <Text className="text-on-surface font-medium">{mascararTelefone(status.telefone)}</Text>
                {status.verificadoEm && (
                  <div>
                    <Text className="text-xs text-on-surface-variant">
                      Vinculado em {new Date(status.verificadoEm).toLocaleDateString('pt-BR')}
                    </Text>
                  </div>
                )}
              </div>
            </div>
            <Tag color="success">Ativo</Tag>
          </div>
        </Card>
      )}

      {pendente && (
        <Card className="bg-surface-container border-outline-variant" size="small">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClockCircleOutlined className="text-warning" />
                <Text className="text-on-surface font-medium">{mascararTelefone(status?.telefone)}</Text>
              </div>
              <Tag color="warning">Aguardando confirmação</Tag>
            </div>
            <Paragraph className="text-sm text-on-surface-variant !mb-0">
              Enviamos um código de 6 dígitos para este número. Responda só com o código na conversa com o bot no
              WhatsApp para ativar o vínculo.
            </Paragraph>
            <Text className="block text-xs text-on-surface-variant">
              O código vale {VALIDADE_CODIGO_MINUTOS} minutos e aceita até {TENTATIVAS_CODIGO} tentativas. Um novo
              código pode ser pedido depois de 1 minuto.
            </Text>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={conferirConfirmacao} loading={conferindo} icon={<CheckCircleOutlined />}>
                Já confirmei
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={reenviarCodigo}
                loading={reenviando}
                disabled={esperaReenvio > 0}
                icon={<ReloadOutlined />}
              >
                {esperaReenvio > 0 ? `Reenviar em ${esperaReenvio} s` : 'Reenviar código'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {erro && <Alert type="error" title={erro} showIcon />}

      <Card className="bg-surface-container border-outline-variant">
        <Form form={form} layout="vertical" onFinish={salvar}>
          <Form.Item
            name="telefone"
            label={<Text className="text-on-surface">Número de telefone</Text>}
            getValueFromEvent={(event: { target: { value: string } }) => mascararTelefone(event.target.value)}
            rules={[
              { required: true, message: 'Informe o número de telefone.' },
              {
                validator: (_, valor: string) => {
                  const digitos = somenteDigitosTelefone(valor ?? '').length;
                  return !valor || (digitos >= 10 && digitos <= 15)
                    ? Promise.resolve()
                    : Promise.reject(new Error(`Informe um número válido (ex: ${PLACEHOLDER_TELEFONE}).`));
                }
              }
            ]}
            extra={
              <Text className="text-xs text-on-surface-variant">
                Informe o número com código do país e DDD (ex: {PLACEHOLDER_TELEFONE}).
              </Text>
            }
          >
            <Input type="tel" inputMode="tel" autoComplete="tel" placeholder={PLACEHOLDER_TELEFONE} prefix={<MobileOutlined />} disabled={salvando} />
          </Form.Item>

          <div className="flex gap-2">
            <Button type="submit" loading={salvando} icon={<WhatsAppOutlined />}>
              {status?.ativo ? 'Atualizar número' : 'Vincular WhatsApp'}
            </Button>

            {(status?.ativo || pendente) && (
              <Popconfirm
                title="Desvincular WhatsApp?"
                description="O bot não responderá mais mensagens deste número."
                onConfirm={desativar}
                okText="Desvincular"
                cancelText="Cancelar"
                okButtonProps={{ danger: true }}
              >
                <Button variant="danger" icon={<DisconnectOutlined />} loading={salvando}>
                  Desvincular
                </Button>
              </Popconfirm>
            )}
          </div>
        </Form>
      </Card>

      <Alert
        type="info"
        showIcon
        title="Como funciona"
        description={
          <ul className="list-disc list-inside text-sm space-y-1 mt-1">
            <li>Envie uma mensagem para o número do assistente no WhatsApp.</li>
            <li>O agente responde perguntas financeiras e registra lançamentos.</li>
            <li>Envie foto de comprovante ou áudio — o agente extrai os dados.</li>
            <li>Somente números cadastrados e confirmados aqui receberão respostas.</li>
            <li>O vínculo só é ativado depois que você responde, no WhatsApp, o código enviado ao número.</li>
          </ul>
        }
      />

      {/* ── Alertas ───────────────────────────────────────────────── */}
      <Divider className="border-outline-variant" />

      <div className="flex items-center gap-2">
        <BellOutlined className="text-primary text-2xl" />
        <Title level={4} className="!mb-0 !text-on-surface">
          Alertas proativos
        </Title>
      </div>

      <Paragraph className="text-on-surface-variant !mb-0">
        Receba mensagens automáticas no WhatsApp antes do vencimento das suas contas.
      </Paragraph>

      <Card className="bg-surface-container border-outline-variant">
        <Form
          form={formAlertas}
          layout="vertical"
          onFinish={salvarAlertas}
          initialValues={alertas ?? { receberVencimento: true, diasAntecedenciaVencimento: 3, receberLimiteCategoria: false, receberLimiteResponsavel: false }}
        >
          <Form.Item
            name="receberVencimento"
            valuePropName="checked"
          >
            <Switch
              checkedChildren="Ativo"
              unCheckedChildren="Inativo"
              disabled={salvandoAlertas}
            />
            <Text className="text-on-surface ml-3">Lembrete de vencimento</Text>
          </Form.Item>

          <Form.Item
            noStyle
            shouldUpdate={(prev, cur) => prev.receberVencimento !== cur.receberVencimento}
          >
            {({ getFieldValue }) =>
              getFieldValue('receberVencimento') ? (
                <Form.Item
                  name="diasAntecedenciaVencimento"
                  label={<Text className="text-on-surface">Dias de antecedência</Text>}
                  rules={[{ required: true, type: 'number', min: 1, max: 30 }]}
                  extra={
                    <Text className="text-xs text-on-surface-variant">
                      Quantos dias antes do vencimento avisar (1–30).
                    </Text>
                  }
                >
                  <InputNumber min={1} max={30} disabled={salvandoAlertas} className="w-24" />
                </Form.Item>
              ) : null
            }
          </Form.Item>

          <Form.Item name="receberLimiteCategoria" valuePropName="checked">
            <Switch
              checkedChildren="Ativo"
              unCheckedChildren="Inativo"
              disabled
            />
            <Text className="text-on-surface-variant ml-3">Aviso de limite por categoria</Text>
            <Tag className="ml-2" color="default">Em breve</Tag>
          </Form.Item>

          <Form.Item name="receberLimiteResponsavel" valuePropName="checked">
            <Switch
              checkedChildren="Ativo"
              unCheckedChildren="Inativo"
              disabled
            />
            <Text className="text-on-surface-variant ml-3">Aviso de limite por responsável</Text>
            <Tag className="ml-2" color="default">Em breve</Tag>
          </Form.Item>

          <Button type="submit" loading={salvandoAlertas} disabled={!status?.ativo} icon={<CheckCircleOutlined />}>
            Salvar alertas
          </Button>

          {!status?.ativo && (
            <Text className="text-xs text-on-surface-variant ml-3">
              Vincule o WhatsApp primeiro para ativar alertas.
            </Text>
          )}
        </Form>
      </Card>
    </div>
  );
}