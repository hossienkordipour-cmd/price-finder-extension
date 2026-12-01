import { finalizePresentation } from "file:///C:/Users/User/.codex/plugins/cache/openai-primary-runtime/presentations/26.1130.10127/skills/presentations/container_tools/artifact_tool_utils.mjs";
const [workspaceDir,work,python,skill]=process.argv.slice(2);
console.log(await finalizePresentation({
 workspaceDir,candidatePath:work+'/embedded-v2.pptx',finalPath:workspaceDir+'output/PIQO-Pitch-Mint-Ravi-FA.pptx',
 pythonExecutable:python,integrityValidatorPath:skill+'container_tools/inspect_presentation_package_integrity.py',
 layoutValidatorPath:skill+'container_tools/inspect_presentation_layout_geometry.py',
 explicitTotalSlideCount:14, requiredNativeTableOwnerSlides:[8],
 layoutArgs:['--expected-slide-size-emu','12192000,6858000','--require-native-table-slide','8'],
 fontPolicy:{basis:'user_request',families:['Ravi']},verifyArtifactToolImport:true,receiptPath:work+'/validation.json'
}));