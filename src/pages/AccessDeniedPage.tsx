import { Button, Result } from 'antd';
import { Link } from 'react-router-dom';

export function AccessDeniedPage() {
  return (
    <Result
      status="403"
      title="Acesso negado"
      subTitle="Seu papel neste espaço não permite acessar esta tela. Peça a um administrador do espaço, ou troque de espaço."
      extra={
        <Button type="primary">
          <Link to="/dashboard">Voltar ao dashboard</Link>
        </Button>
      }
    />
  );
}
