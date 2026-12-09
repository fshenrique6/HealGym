export const STATUS_API = {
      CONECTANDO: 'conectando',
      ONLINE: 'online',
      INSTAVEL: 'instavel',
      OFFLINE: 'offline',
};
    
export function formatarUptime(segundos) {
    if (
        typeof segundos !== 'number' ||
        !Number.isFinite(segundos) ||
        segundos < 0
    )
    return null;
    
    const total = Math.floor(segundos);
    
    const dias = Math.floor(total / 86400);
    const horas = Math.floor((total % 86400) / 3600);
    const minutos = Math.floor((total % 3600) / 60);
    const resto = total % 60;
    
    if (dias > 0) return `${dias}d ${horas}h`;
    if (horas > 0) return `${horas}h ${minutos}m`;
    if (minutos > 0) return `${minutos}m ${resto}s`;
    return `${resto}s`;
}
    
export function montarMensagemStatus(estado, dados) {
    if (estado === STATUS_API.CONECTANDO) return 'Conectando...';
    if (estado === STATUS_API.OFFLINE) return 'API indisponível';
    if (estado === STATUS_API.INSTAVEL)
    return 'API instável · Banco de dados indisponível';
    
    const partes = ['API online'];
    
    const uptime = formatarUptime(dados?.uptimeSeconds);
    if (uptime !== null) partes.push(`Uptime: ${uptime}`);
    
    const consultas = dados?.requestCount;
    if (Number.isInteger(consultas) && consultas >= 0)
        partes.push(`Consultas: ${consultas}`);
    
      return partes.join(' · ');
}