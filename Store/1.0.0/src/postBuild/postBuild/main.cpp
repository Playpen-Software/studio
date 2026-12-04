#include <windows.h>
#include <shlobj.h>
#include <iostream>
#include <filesystem>
#include <vector>
#include <fstream>
#include <cstdint>
#include <string>

namespace fs = std::filesystem;

#pragma pack(push, 1)
struct ICONDIR
{
    uint16_t idReserved;
    uint16_t idType;
    uint16_t idCount;
};

struct ICONDIRENTRY
{
    uint8_t  bWidth;
    uint8_t  bHeight;
    uint8_t  bColorCount;
    uint8_t  bReserved;
    uint16_t wPlanes;
    uint16_t wBitCount;
    uint32_t dwBytesInRes;
    uint32_t dwImageOffset;
};

struct GRPICONDIRENTRY
{
    uint8_t  bWidth;
    uint8_t  bHeight;
    uint8_t  bColorCount;
    uint8_t  bReserved;
    uint16_t wPlanes;
    uint16_t wBitCount;
    uint32_t dwBytesInRes;
    uint16_t nID;
};
#pragma pack(pop)

bool HasEmbeddedIcon(const fs::path& exePath)
{
    HMODULE hMod = LoadLibraryExW(
        exePath.c_str(),
        nullptr,
        LOAD_LIBRARY_AS_DATAFILE | LOAD_LIBRARY_AS_IMAGE_RESOURCE
    );

    if (!hMod)
        return false;

    HRSRC hRes = FindResourceW(hMod, MAKEINTRESOURCEW(1), MAKEINTRESOURCEW(14)); // RT_GROUP_ICON
    bool found = (hRes != nullptr);
    FreeLibrary(hMod);
    return found;
}

bool EmbedIconIntoExecutable(const fs::path& exePath, const fs::path& icoPath)
{
    std::ifstream file(icoPath, std::ios::binary);
    if (!file)
    {
        std::wcerr << L"[ERROR] Could not open icon file: " << icoPath.wstring() << std::endl;
        return false;
    }

    std::vector<uint8_t> icoData(
        (std::istreambuf_iterator<char>(file)),
        std::istreambuf_iterator<char>()
    );
    file.close();

    if (icoData.size() < sizeof(ICONDIR))
        return false;

    const auto* header = reinterpret_cast<const ICONDIR*>(icoData.data());
    if (header->idReserved != 0 || header->idType != 1 || header->idCount == 0)
    {
        std::wcerr << L"[ERROR] Invalid .ico format: " << icoPath.wstring() << std::endl;
        return false;
    }

    size_t dirSize = sizeof(ICONDIR) + header->idCount * sizeof(ICONDIRENTRY);
    if (icoData.size() < dirSize)
        return false;

    const auto* entries = reinterpret_cast<const ICONDIRENTRY*>(icoData.data() + sizeof(ICONDIR));

    HANDLE hUpdate = BeginUpdateResourceW(exePath.c_str(), FALSE);
    if (!hUpdate)
    {
        std::wcerr << L"[ERROR] BeginUpdateResourceW failed (" << GetLastError()
            << L") on: " << exePath.wstring() << std::endl;
        return false;
    }

    std::vector<uint8_t> groupBuffer(sizeof(ICONDIR) + header->idCount * sizeof(GRPICONDIRENTRY));
    memcpy(groupBuffer.data(), header, sizeof(ICONDIR));
    auto* grpEntries = reinterpret_cast<GRPICONDIRENTRY*>(groupBuffer.data() + sizeof(ICONDIR));

    for (uint16_t i = 0; i < header->idCount; i++)
    {
        const auto& entry = entries[i];
        if (entry.dwImageOffset + entry.dwBytesInRes > icoData.size())
        {
            EndUpdateResourceW(hUpdate, TRUE);
            return false;
        }

        uint16_t iconId = i + 1;
        if (!UpdateResourceW(
            hUpdate,
            MAKEINTRESOURCEW(3), // RT_ICON
            MAKEINTRESOURCEW(iconId),
            MAKELANGID(LANG_NEUTRAL, SUBLANG_NEUTRAL),
            const_cast<uint8_t*>(icoData.data() + entry.dwImageOffset),
            entry.dwBytesInRes))
        {
            std::wcerr << L"[ERROR] UpdateResourceW (RT_ICON) failed: " << GetLastError() << std::endl;
            EndUpdateResourceW(hUpdate, TRUE);
            return false;
        }

        grpEntries[i].bWidth = entry.bWidth;
        grpEntries[i].bHeight = entry.bHeight;
        grpEntries[i].bColorCount = entry.bColorCount;
        grpEntries[i].bReserved = entry.bReserved;
        grpEntries[i].wPlanes = entry.wPlanes;
        grpEntries[i].wBitCount = entry.wBitCount;
        grpEntries[i].dwBytesInRes = entry.dwBytesInRes;
        grpEntries[i].nID = iconId;
    }

    if (!UpdateResourceW(
        hUpdate,
        MAKEINTRESOURCEW(14), // RT_GROUP_ICON
        MAKEINTRESOURCEW(1),
        MAKELANGID(LANG_NEUTRAL, SUBLANG_NEUTRAL),
        groupBuffer.data(),
        static_cast<DWORD>(groupBuffer.size())))
    {
        std::wcerr << L"[ERROR] UpdateResourceW (RT_GROUP_ICON) failed: " << GetLastError() << std::endl;
        EndUpdateResourceW(hUpdate, TRUE);
        return false;
    }

    if (!EndUpdateResourceW(hUpdate, FALSE))
    {
        std::wcerr << L"[ERROR] EndUpdateResourceW failed: " << GetLastError() << std::endl;
        return false;
    }

    return true;
}

int wmain(int argc, wchar_t* argv[])
{
    fs::path buildBundleDir = fs::path(L"build") / L"dev-win-x64" / L"PlaypenStore-dev";
    fs::path customLauncher = fs::path(L"launcher") / L"build" / L"launcher.exe";
    fs::path iconPath = fs::path(L"assets") / L"icon.ico";
    bool force = false;

    for (int i = 1; i < argc; i++)
    {
        std::wstring arg = argv[i];
        if (arg == L"--bundle" && i + 1 < argc)
            buildBundleDir = argv[++i];
        else if (arg == L"--launcher" && i + 1 < argc)
            customLauncher = argv[++i];
        else if (arg == L"--icon" && i + 1 < argc)
            iconPath = argv[++i];
        else if (arg == L"--force")
            force = true;
    }

    std::wcout << L"=== PLAYPEN POST-BUILD ===" << std::endl;
    std::wcout << L"Working Dir: " << fs::current_path().wstring() << std::endl;
    std::wcout << L"Bundle Dir:  " << buildBundleDir.wstring() << std::endl;
    std::wcout << L"Icon Path:   " << iconPath.wstring() << std::endl;

    if (!fs::exists(buildBundleDir))
    {
        std::wcerr << L"[ERROR] Bundle directory not found: " << buildBundleDir.wstring() << std::endl;
        return 1;
    }

    if (!fs::exists(iconPath))
    {
        std::wcerr << L"[ERROR] Icon file not found: " << iconPath.wstring() << std::endl;
        return 1;
    }

    fs::path binDir = buildBundleDir / L"bin";
    fs::path resourcesDir = buildBundleDir / L"Resources";
    fs::path targetLauncher = binDir / L"launcher.exe";
    fs::path targetBun = binDir / L"bun.exe";
    fs::path bundledIcon = resourcesDir / L"app.ico";

    // 1. Copy custom launcher (already has its own .rc icon compiled in)
    if (fs::exists(customLauncher))
    {
        std::error_code ec;
        fs::copy_file(customLauncher, targetLauncher, fs::copy_options::overwrite_existing, ec);
        if (ec)
        {
            std::wcerr << L"[ERROR] Failed to copy custom launcher: "
                << std::wstring(ec.message().begin(), ec.message().end()) << std::endl;
            return 1;
        }
        std::wcout << L"[OK] Replaced bin/launcher.exe with custom launcher." << std::endl;
    }

    // 2. Copy icon into Resources/app.ico so BrowserWindow can load it via relative path
    if (fs::exists(resourcesDir))
    {
        std::error_code ec;
        fs::copy_file(iconPath, bundledIcon, fs::copy_options::overwrite_existing, ec);
        if (!ec)
            std::wcout << L"[OK] Copied icon to Resources/app.ico" << std::endl;
    }

    // 3. Stamp icon onto bun.exe only
    if (!fs::exists(targetBun))
    {
        std::wcerr << L"[ERROR] Missing bun.exe: " << targetBun.wstring() << std::endl;
        return 1;
    }

    if (!force && HasEmbeddedIcon(targetBun))
    {
        std::wcout << L"[SKIP] Icon already embedded in bun.exe" << std::endl;
    }
    else if (EmbedIconIntoExecutable(targetBun, iconPath))
    {
        std::wcout << L"[OK] Embedded icon into bun.exe" << std::endl;
    }
    else
    {
        return 1;
    }

    // 4. Refresh Windows Explorer icon cache notification
    SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, nullptr, nullptr);

    std::wcout << L"=== POST-BUILD COMPLETE ===" << std::endl;
    return 0;
}