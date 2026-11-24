<?xml version="1.0" encoding="utf-8"?>
<!--
  Se copia como web.config a la carpeta app<Proyecto> del servidor (la primera vez).
  Angular usa rutas del lado del cliente: sin esta regla, recargar /app<Proyecto>/productos da 404.
  Requiere el modulo "URL Rewrite" de IIS (instalado en la .28; sin confirmar en la .10).
-->
<configuration>
  <system.webServer>
    <rewrite>
      <rules>
        <rule name="Angular rutas" stopProcessing="true">
          <match url=".*" />
          <conditions logicalGrouping="MatchAll">
            <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
            <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
          </conditions>
          <action type="Rewrite" url="index.html" />
        </rule>
      </rules>
    </rewrite>
    <staticContent>
      <remove fileExtension=".json" />
      <mimeMap fileExtension=".json" mimeType="application/json" />
    </staticContent>
    <httpProtocol>
      <customHeaders>
        <add name="X-Content-Type-Options" value="nosniff" />
      </customHeaders>
    </httpProtocol>
  </system.webServer>
</configuration>
