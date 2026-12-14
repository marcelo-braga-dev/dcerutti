<?php

namespace App\Providers;

use App\Auth\HasherDeTransicao;
use App\Auth\ProvedorDeUsuarios;
use App\Services\Config;
use App\Services\Pagamentos\GatewayFalso;
use App\Services\WhatsApp\Motor;
use App\Services\WhatsApp\MotorFalso;
use App\Services\WhatsApp\MotorGowa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Hashing\BcryptHasher;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->scoped(Config::class);
        // O simulado guarda o que foi pedido (os testes conferem) e a próxima falha combinada.
        $this->app->singleton(GatewayFalso::class);
        // WhatsApp (docs/33): o motor se troca aqui. O simulado nunca vale com o site no ar.
        $this->app->singleton(MotorFalso::class);
        $this->app->bind(Motor::class, fn ($app) => $app->make(config('services.whatsapp.motor') === 'falso' && ! $app->isProduction() ? MotorFalso::class : MotorGowa::class));
    }

    public function boot(): void
    {
        Hash::extend('transicao', fn () => new HasherDeTransicao(new BcryptHasher(config('hashing.bcrypt', []))));
        Auth::provider('dcerutti', fn ($app, array $config) => new ProvedorDeUsuarios($app['hash'], $config['model']));
        Model::preventLazyLoading(! $this->app->isProduction());
    }
}
