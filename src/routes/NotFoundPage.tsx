import { Result } from 'antd';
import { Button } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <Result
      status="404"
      title="Página não encontrada"
      subTitle="O endereço acessado não existe ou foi movido."
      // Um único elemento interativo: link com aparência de botão (não <a> dentro de <button>) — CC-05.
      extra={<Button to="/dashboard">Voltar ao dashboard</Button>}
    />
  );
}
