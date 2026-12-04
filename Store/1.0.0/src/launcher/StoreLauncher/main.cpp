#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <iostream>
#include <filesystem>
#include <vector>
#include <string>
#include <fstream>
#include <sstream>
#include <stdexcept>
#include <cwchar>
#include <cstdio>

namespace fs = std::filesystem;

struct AppMetadata
{
    std::wstring identifier;
    std::wstring channel;
    std::wstring name;
};

std::wstring Utf8ToWide(const std::string& str)
{
    if (str.empty())
        return L"";

    int sizeNeeded = MultiByteToWideChar(CP_UTF8, 0, str.data(), static_cast<int>(str.size()), nullptr, 0);
    if (sizeNeeded <= 0)
        return std::wstring(str.begin(), str.end());

    std::wstring result(sizeNeeded, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, str.data(), static_cast<int>(str.size()), result.data(), sizeNeeded);
    return result;
}

std::string ExtractJsonStringValue(const std::string& json, const std::string& key)
{
    std::string searchKey = "\"" + key + "\"";
    size_t position = json.find(searchKey);
    if (position == std::string::npos)
        return "";

    position = json.find(':', position + searchKey.size());
    if (position == std::string::npos)
        return "";

    position = json.find('"', position + 1);
    if (position == std::string::npos)
        return "";

    size_t end = position + 1;
    while (end < json.size())
    {
        if (json[end] == '"' && json[end - 1] != '\\')
            break;
        end++;
    }

    if (end >= json.size())
        return "";

    return json.substr(position + 1, end - position - 1);
}

AppMetadata ReadVersionMetadata(const fs::path& versionFile)
{
    AppMetadata meta;
    std::ifstream file(versionFile);
    if (!file)
        return meta;

    std::stringstream stream;
    stream << file.rdbuf();
    std::string content = stream.str();

    meta.channel = Utf8ToWide(ExtractJsonStringValue(content, "channel"));
    meta.identifier = Utf8ToWide(ExtractJsonStringValue(content, "identifier"));
    meta.name = Utf8ToWide(ExtractJsonStringValue(content, "name"));

    return meta;
}

std::wstring GetLocalAppDataPath()
{
    PWSTR rawPath = nullptr;
    HRESULT hr = SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &rawPath);
    if (SUCCEEDED(hr) && rawPath)
    {
        std::wstring result(rawPath);
        CoTaskMemFree(rawPath);
        return result;
    }

    wchar_t envBuf[32768]{};
    DWORD len = GetEnvironmentVariableW(L"LOCALAPPDATA", envBuf, static_cast<DWORD>(std::size(envBuf)));
    if (len > 0 && len < std::size(envBuf))
        return std::wstring(envBuf, len);

    throw std::runtime_error("Unable to resolve LOCALAPPDATA directory.");
}

std::wstring QuoteArgument(const std::wstring& argument)
{
    std::wstring result = L"\"";
    size_t backslashes = 0;

    for (wchar_t character : argument)
    {
        if (character == L'\\')
        {
            backslashes++;
        }
        else if (character == L'"')
        {
            result.append(backslashes * 2 + 1, L'\\');
            result += L'"';
            backslashes = 0;
        }
        else
        {
            result.append(backslashes, L'\\');
            backslashes = 0;
            result += character;
        }
    }

    result.append(backslashes * 2, L'\\');
    result += L'"';

    return result;
}

std::wstring EscapeJson(const std::wstring& s)
{
    std::wstring out;
    for (wchar_t c : s)
    {
        if (c == L'\\') out += L"\\\\";
        else if (c == L'"') out += L"\\\"";
        else if (c == L'\n') out += L"\\n";
        else if (c == L'\r') out += L"\\r";
        else if (c == L'\t') out += L"\\t";
        else out += c;
    }
    return out;
}

std::wstring GetExecutablePath()
{
    std::vector<wchar_t> buffer(32768);

    DWORD length = GetModuleFileNameW(
        nullptr,
        buffer.data(),
        static_cast<DWORD>(buffer.size())
    );

    if (length == 0 || length >= buffer.size())
        throw std::runtime_error("Unable to determine launcher path.");

    return std::wstring(buffer.data(), length);
}

bool IsDevelopmentBuild(const std::wstring& channel)
{
    if (channel.empty())
        return false;

    return channel == L"dev" ||
        (channel != L"stable" && channel != L"canary");
}

bool IsConsoleForced()
{
    wchar_t value[8]{};

    DWORD length = GetEnvironmentVariableW(
        L"ELECTROBUN_CONSOLE",
        value,
        static_cast<DWORD>(std::size(value))
    );

    return length > 0 && length < std::size(value) &&
        std::wstring(value) == L"1";
}

void InitializeConsole(bool dedicatedConsole)
{
    if (dedicatedConsole)
    {
        FreeConsole();
        AllocConsole();
    }
    else if (!AttachConsole(ATTACH_PARENT_PROCESS))
    {
        if (GetLastError() == ERROR_INVALID_HANDLE)
            AllocConsole();
    }

    FILE* fp = nullptr;
    freopen_s(&fp, "CONOUT$", "w", stdout);
    freopen_s(&fp, "CONOUT$", "w", stderr);
    freopen_s(&fp, "CONIN$", "r", stdin);

    std::wcout.clear();
    std::wcerr.clear();
    std::wcin.clear();
}

std::vector<wchar_t> BuildEnvironmentBlock()
{
    LPWCH environment = GetEnvironmentStringsW();

    if (!environment)
        throw std::runtime_error("Unable to retrieve environment variables.");

    std::vector<wchar_t> result;
    LPWCH current = environment;

    while (*current)
    {
        size_t length = wcslen(current);
        result.insert(result.end(), current, current + length + 1);
        current += length + 1;
    }

    result.push_back(L'\0');

    FreeEnvironmentStringsW(environment);

    return result;
}

int WINAPI WinMain(
    HINSTANCE hInstance,
    HINSTANCE hPrevInstance,
    LPSTR lpCmdLine,
    int nCmdShow
)
{
    try
    {
        int argc = 0;
        LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
        if (!argv)
            throw std::runtime_error("Unable to parse launcher arguments.");

        bool enableConsole = false;
        bool isStoreCli = false;
        std::vector<std::wstring> forwardedArgs;

        for (int i = 1; i < argc; i++)
        {
            std::wstring arg = argv[i];

            // Forward every argument unmodified to Bun
            forwardedArgs.push_back(arg);

            if (arg == L"--store-cli")
            {
                isStoreCli = true;
                enableConsole = true;
            }
            else if (arg == L"--console" || arg == L"--debug")
            {
                enableConsole = true;
            }
        }

        LocalFree(argv);

        fs::path launcherPath = GetExecutablePath();
        fs::path appRoot = launcherPath.parent_path();
        fs::path parentDir = appRoot.parent_path();

        fs::path bunExe = appRoot / L"bun.exe";
        fs::path resourcesDir = parentDir / L"Resources";
        // Electrobun's entry point is Resources\main.js (which bootstraps the event loop and loads app\bun\index.js)
        fs::path entryScript = resourcesDir / L"main.js";
        fs::path versionFile = resourcesDir / L"version.json";

        AppMetadata meta = ReadVersionMetadata(versionFile);

        std::wstring channel = meta.channel.empty() ? L"dev" : meta.channel;
        std::wstring identifier = !meta.identifier.empty()
            ? meta.identifier
            : (!meta.name.empty() ? meta.name : L"store.playpensoftware.com");
        std::wstring installRootName = parentDir.filename().wstring();

        // Resolve %LOCALAPPDATA%\<app identifier>\<release branch>
        fs::path localAppData = GetLocalAppDataPath();
        fs::path appDataRoot = localAppData / identifier / channel;
        fs::path webViewDataDir = appDataRoot / L"WebView2";
        fs::path storeDataDir = appDataRoot / L"store";

        fs::create_directories(webViewDataDir);
        fs::create_directories(storeDataDir);

        bool developmentBuild = IsDevelopmentBuild(channel);
        bool consoleMode = enableConsole || developmentBuild || IsConsoleForced();

        if (consoleMode)
            InitializeConsole(isStoreCli);

        std::wcout << L"=== PLAYPEN STORE LAUNCHER ===" << std::endl;
        std::wcout << L"Launcher: " << launcherPath.wstring() << std::endl;
        std::wcout << L"Runtime: " << bunExe.wstring() << std::endl;
        std::wcout << L"Entry: " << entryScript.wstring() << std::endl;
        std::wcout << L"Working directory: " << appRoot.wstring() << std::endl;
        std::wcout << L"AppData root: " << appDataRoot.wstring() << std::endl;

        if (!fs::exists(bunExe))
            throw std::runtime_error("bun.exe is missing.");

        if (!fs::exists(entryScript))
            throw std::runtime_error("Resources/main.js is missing.");

        std::wstring launcherPid = std::to_wstring(GetCurrentProcessId());

        // Serialize forwarded args as JSON in case main.js filters Bun.argv
        std::wstring jsonArgs = L"[";
        for (size_t i = 0; i < forwardedArgs.size(); i++)
        {
            if (i > 0) jsonArgs += L",";
            jsonArgs += L"\"" + EscapeJson(forwardedArgs[i]) + L"\"";
        }
        jsonArgs += L"]";

        SetEnvironmentVariableW(L"ICU_DATA", appRoot.wstring().c_str());
        SetEnvironmentVariableW(L"ELECTROBUN_LAUNCHER_PID", launcherPid.c_str());
        SetEnvironmentVariableW(L"ELECTROBUN_INSTALL_ROOT_NAME", installRootName.c_str());
        SetEnvironmentVariableW(L"ELECTROBUN_APP_IDENTIFIER", identifier.c_str());
        SetEnvironmentVariableW(L"ELECTROBUN_CHANNEL", channel.c_str());
        SetEnvironmentVariableW(L"ELECTROBUN_APPDATA_PATH", appDataRoot.wstring().c_str());
        SetEnvironmentVariableW(L"ELECTROBUN_USER_DATA_PATH", storeDataDir.wstring().c_str());
        SetEnvironmentVariableW(L"WEBVIEW2_USER_DATA_FOLDER", webViewDataDir.wstring().c_str());
        SetEnvironmentVariableW(L"PLAYPEN_LAUNCH_ARGS", jsonArgs.c_str());

        std::wcout << L"ICU_DATA: " << appRoot.wstring() << std::endl;
        std::wcout << L"Launcher PID: " << launcherPid << std::endl;
        std::wcout << L"Install Root Name: " << installRootName << std::endl;
        std::wcout << L"Identifier: " << identifier << std::endl;
        std::wcout << L"Channel: " << channel << std::endl;
        std::wcout << L"Development build: " << (developmentBuild ? L"Yes" : L"No") << std::endl;
        std::wcout << L"Console mode: " << (consoleMode ? L"Yes" : L"No") << std::endl;

        std::wstring commandLine = QuoteArgument(bunExe.wstring());
        commandLine += L" " + QuoteArgument(entryScript.wstring());

        for (const auto& arg : forwardedArgs)
        {
            commandLine += L" ";
            commandLine += QuoteArgument(arg);
        }

        std::vector<wchar_t> commandBuffer(commandLine.begin(), commandLine.end());
        commandBuffer.push_back(L'\0');

        std::vector<wchar_t> environmentBlock = BuildEnvironmentBlock();

        HANDLE hJob = CreateJobObjectW(nullptr, nullptr);
        if (hJob)
        {
            JOBOBJECT_EXTENDED_LIMIT_INFORMATION jobInfo{};
            jobInfo.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                hJob,
                JobObjectExtendedLimitInformation,
                &jobInfo,
                sizeof(jobInfo)
            );
        }

        STARTUPINFOW startupInfo{};
        startupInfo.cb = sizeof(startupInfo);

        BOOL inheritHandles = FALSE;
        DWORD creationFlags = CREATE_UNICODE_ENVIRONMENT;

        if (!consoleMode)
        {
            creationFlags |= CREATE_NO_WINDOW;
        }

        PROCESS_INFORMATION processInfo{};

        std::wcout << L"\nLaunching Bun..." << std::endl;
        std::wcout << L"Command: " << commandLine << std::endl;

        BOOL success = CreateProcessW(
            bunExe.c_str(),
            commandBuffer.data(),
            nullptr,
            nullptr,
            inheritHandles,
            creationFlags,
            environmentBlock.data(),
            appRoot.c_str(),
            &startupInfo,
            &processInfo
        );

        if (!success)
        {
            DWORD error = GetLastError();
            if (hJob)
                CloseHandle(hJob);

            std::wcerr << L"CreateProcessW failed: " << error << std::endl;
            return static_cast<int>(error);
        }

        if (hJob)
        {
            AssignProcessToJobObject(hJob, processInfo.hProcess);
        }

        std::wcout << L"Bun started successfully. PID: "
            << processInfo.dwProcessId << std::endl;

        CloseHandle(processInfo.hThread);

        DWORD waitResult = WaitForSingleObject(
            processInfo.hProcess,
            INFINITE
        );

        DWORD exitCode = 1;

        if (waitResult == WAIT_OBJECT_0)
        {
            if (!GetExitCodeProcess(processInfo.hProcess, &exitCode))
                exitCode = 1;
        }
        else
        {
            std::wcerr << L"Process wait failed: "
                << GetLastError() << std::endl;
        }

        CloseHandle(processInfo.hProcess);

        std::wcout << L"Bun exited with code: "
            << exitCode << std::endl;

        if (enableConsole)
        {
            std::wcout << L"\nPress Enter to close this window..."
                << std::endl;

            std::wcin.get();
        }

        if (hJob)
            CloseHandle(hJob);

        return static_cast<int>(exitCode);
    }
    catch (const std::exception& exception)
    {
        std::cerr << "LAUNCHER ERROR: "
            << exception.what() << std::endl;

        return 1;
    }
}