// PM2 na VPS para a versão Laravel: a fila (avisos do Mercado Pago) e o agendador (conciliação a cada 10 min,
// manutenção de hora em hora). O site em si é servido pelo PHP-FPM, não pelo PM2.
// Como root: bash deploy/pm2.sh start laravel/deploy/ecosystem.config.cjs && bash deploy/pm2.sh save
module.exports = {
  apps: [
    {
      name: 'dcerutti-fila',
      cwd: `${__dirname}/..`,
      script: 'artisan',
      args: 'queue:work --sleep=3 --tries=1 --max-time=3600',
      interpreter: '/usr/bin/php',
      exec_mode: 'fork',
      instances: 1,
      max_memory_restart: '300M',
      env: { HOME: '/home/dcerutti' },
    },
    {
      name: 'dcerutti-agenda',
      cwd: `${__dirname}/..`,
      script: 'artisan',
      args: 'schedule:work',
      interpreter: '/usr/bin/php',
      exec_mode: 'fork',
      instances: 1,
      max_memory_restart: '300M',
      env: { HOME: '/home/dcerutti' },
    },
  ],
};
