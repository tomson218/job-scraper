@echo off
rem Renders the UML diagrams docs\diagrams\*.puml to PNG next to them.
rem Needs Java and the PlantUML jar (https://plantuml.com/download); set PLANTUML_JAR to its path.
rem Rendering is local (layout "smetana"), so Graphviz is not needed and nothing is sent anywhere.
chcp 65001 >nul
cd /d "%~dp0..\docs\diagrams"
if "%PLANTUML_JAR%"=="" (
  echo Set PLANTUML_JAR to the path of plantuml.jar, e.g. set PLANTUML_JAR=C:\tools\plantuml.jar
  exit /b 1
)
java -Djava.awt.headless=true -jar "%PLANTUML_JAR%" -tpng -charset UTF-8 0*.puml
exit /b %ERRORLEVEL%
