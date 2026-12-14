// PM2 na VPS para a versão Laravel: o PHP-FPM do site, a fila (avisos do Mercado Pago) e o agendador (conciliação a
// cada 10 min, manutenção de hora em hora). Tudo como o usuário dcerutti, com o PHP 8.4 do painel do servidor.
// Como root: bash deploy/pm2.sh start deploy/ecosystem.config.cjs && bash deploy/pm2.sh save
const PHP_DIR = '/www/server/php/84';
const EXT = `${PHP_DIR}/lib/php/extensions/no-debug-non-zts-20240924`;
// Sem php.ini (-n): só as extensões e opções que o app usa (o php.ini do painel desliga proc_open, usado no login).
const PHP_INI = [
  `extension=${EXT}/zip.so`,
  `extension=${EXT}/fileinfo.so`,
  `extension=${EXT}/exif.so`,
  `extension=${EXT}/imagick.so`,
  `zend_extension=${EXT}/opcache.so`,
  'opcache.enable=1',
  'opcache.enable_cli=0',
  'opcache.memory_consumption=128',
  'opcache.validate_timestamps=1',
  'date.timezone=America/Sao_Paulo',
  'memory_limit=512M',
].flatMap((d) => ['-d', d]);

const artisan = (name, args) => ({
  name,
  cwd: `${__dirname}/..`,
  script: `${PHP_DIR}/bin/php`,
  args: ['-n', ...PHP_INI, 'artisan', ...args],
  interpreter: 'none',
  exec_mode: 'fork',
  instances: 1,
  max_memory_restart: '300M',
  env: { HOME: '/home/dcerutti', PATH: `${PHP_DIR}/bin:/opt/node-22/bin:/usr/local/bin:/usr/bin:/bin` },
});

module.exports = {
  apps: [
    {
      name: 'dcerutti-php',
      cwd: `${__dirname}/..`,
      script: `${PHP_DIR}/sbin/php-fpm`,
      args: ['-n', ...PHP_INI, '--nodaemonize', '--prefix', `${__dirname}/..`, '--fpm-config', `${__dirname}/php-fpm-pm2.conf`],
      interpreter: 'none',
      exec_mode: 'fork',
      instances: 1,
      kill_timeout: 10000,
      env: { HOME: '/home/dcerutti', PATH: `${PHP_DIR}/bin:/opt/node-22/bin:/usr/local/bin:/usr/bin:/bin` },
    },
    artisan('dcerutti-fila', ['queue:work', '--sleep=3', '--tries=1', '--max-time=3600']),
    // WhatsApp (docs/33): quem recebe e quem envia em filas separadas; um só enviando, para manter a ordem.
    artisan('dcerutti-wa-entrada', ['queue:work', 'whatsapp', '--queue=whatsapp-entrada', '--sleep=1', '--timeout=200', '--max-time=3600']),
    { ...artisan('dcerutti-wa-saida', ['queue:work', 'whatsapp', '--queue=whatsapp-saida', '--sleep=1', '--timeout=130', '--max-time=3600']), kill_timeout: 130000 },
    artisan('dcerutti-agenda', ['schedule:work']),
  ],
};
