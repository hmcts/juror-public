/**
 * Main application file
 */

;(function () {
  'use strict';

  const { AppInsights } = require('./lib/appinsights');

  // Application Insights must start before instrumented modules are loaded.
  new AppInsights();

  const express = require('express');
  const _ = require('lodash');
  const config = require('./config/environment')();
  const http = require('http');
  const ageSettings = require('./objects/ageSettings').ageSettings;
  const app = express();
  const server = http.createServer(app);
  const { Logger } = require('./components/logger');

  const pkg = require(__dirname + '/../package.json');
  const versionStr = pkg.name + ' v' + pkg.version;

  const upperAgeLimitValue = 76;
  const lowerAgeLimitValue = 18;

  let upperAgeLimitSetting;
  let lowerAgeLimitSetting;

  // Initialise
  new Logger(config).initLogger(app);

  // Configure express
  require('./config/express')(app);
  require('./routes')(app);

  console.info('\n\n');
  console.info(_.pad('###########', versionStr.length + 12, '#'));
  console.info('##    '+versionStr+'    ##');
  console.info(_.pad('###########', versionStr.length + 12, '#'));
  console.info('\n\n');

  console.info('app name: ' + pkg.name);
  console.info('app version: ' + pkg.version);
  console.info('node version: ' + process.version);

  // Control server
  function startServer () {
    ageSettings.get(app)
      .then(function (response) {

        response.data.forEach(function(res) {

          switch (res.setting) {
            case '100':
              upperAgeLimitSetting = res.value;
              break;
            case '101':
              lowerAgeLimitSetting = res.value;
              break;
          }
        });

        app.ageSettings = {
          upperAgeLimit: upperAgeLimitSetting,
          lowerAgeLimit: lowerAgeLimitSetting,
        };

        console.info('Retrieved age limit settings:');
        console.info(app.ageSettings);

        if (!app.ageSettings.upperAgeLimit) {
          app.ageSettings.upperAgeLimit = upperAgeLimitValue;
          console.info('Using default for upperAgeLimit: ', app.ageSettings.upperAgeLimit);
        }
        if (!app.ageSettings.lowerAgeLimit) {
          app.ageSettings.lowerAgeLimit = lowerAgeLimitValue;
          console.info('Using default for lowerAgeLimit: ', app.ageSettings.lowerAgeLimit);
        }
      })
      .catch(function (error) {
        console.info('Error retrieving age settings: ', error);

        app.ageSettings = {
          upperAgeLimit: upperAgeLimitValue,
          lowerAgeLimit: lowerAgeLimitValue,
        };
        console.info('Using default age limit values:');
        console.info(app.ageSettings);
      });


    app.pcqSettings = {
      serviceEnabled: null,
      serviceUrl: null,
      serviceReturnUrl: null,
    };


    app.server = server.listen(config.port, config.ip, function () {
      if (config.logConsole !== false) {
        console.info('Express server listening on http://%s:%s', config.ip, config.port);
      }
    });
  }

  async function stopServer () {
    const isProduction = process.env.NODE_ENV === 'production';

    if (!isProduction) {
      return process.exit();
    }

    if (config.logConsole !== false) {
      console.info('Express server shutdown signal received.');
      console.info('Express server closing down.');
    }

    app.server.close();
    await new Promise((res) => setTimeout(res, 5000));

    try {
      await AppInsights.client()?.flush();
    } finally {
      process.exit();
    }
  }

  // Handle shutdown
  process.on('SIGINT', function () {
    stopServer();
  });

  process.on('SIGTERM', function () {
    stopServer();
  });

  //app.logger.debug('NODE_ENV: ', process.env.NODE_ENV);

  // Start the app immediately
  setImmediate(startServer);

  // Expose app
  exports = module.exports = app;

})();
