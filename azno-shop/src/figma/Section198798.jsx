import React from 'react';
const imgIcon = "/assets/3837d792-1c4d-46f2-a591-1af8a2698806.svg";
const imgIcon1 = "/assets/de39c675-7ec8-44e6-95ac-ca7d75483e83.svg";

export default function ContainerMargin() {
  return (
    <div className="content-stretch flex flex-col items-center pt-[16px] px-[16px] relative size-full" data-node-id="20383:198798" data-name="Container:margin">
      <div className="content-stretch flex flex-col items-center max-w-[600px] relative shrink-0 w-[600px]" data-node-id="20383:198799" data-name="Container">
        <div className="backdrop-blur-[16px] bg-[rgba(255,255,255,0.75)] content-stretch flex flex-col h-[64px] items-start max-h-[425.25px] max-w-[512px] overflow-clip p-[12px] relative rounded-[32px] shadow-[0px_0px_1px_0px_rgba(0,0,0,0.12),0px_12px_64px_0px_rgba(0,0,0,0.2)] shrink-0 w-[512px]" data-node-id="20383:198800" data-name="Container">
          <div className="content-stretch flex flex-col items-center relative rounded-[32px] shrink-0 w-full" data-node-id="20383:198801" data-name="Form">
            <div className="content-stretch flex flex-col h-[40px] items-start max-h-[90px] min-h-[40px] overflow-clip pl-[46px] pr-[50px] py-[8px] relative shrink-0 w-[488px]" data-node-id="20383:198802" data-name="Text Area - Search products and stores">
              <p className="[word-break:break-word] font-['GT_Standard_Web:Regular'] leading-[22px] not-italic relative shrink-0 text-[16px] text-[transparent] tracking-[-0.5px] w-full" data-node-id="20383:198803">
                What are you shopping for today?
              </p>
            </div>
            <div className="absolute content-stretch flex items-center justify-center left-0 size-[40px] top-0" data-node-id="20383:198804" data-name="Text">
              <div className="relative shrink-0 size-[20px]" data-node-id="20383:198805" data-name="Icon">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgIcon} />
              </div>
            </div>
            <div className="absolute content-stretch flex h-[40px] items-center left-0 pl-[46px] pr-[50px] top-0 w-[488px]" data-node-id="20383:198807" data-name="Container">
              <div className="content-stretch flex flex-col h-[22px] items-start overflow-clip relative shrink-0 w-[237.516px]" data-node-id="20383:198808" data-name="Text">
                <p className="[word-break:break-word] font-['GT_Standard_Web:Regular'] leading-[22px] not-italic relative shrink-0 text-[16px] text-[rgba(0,0,0,0.56)] tracking-[-0.5px] whitespace-nowrap" data-node-id="20383:198809">
                  What are you shopping for today?
                </p>
              </div>
            </div>
            <div className="absolute content-stretch flex h-[40px] items-center justify-end left-[443px] top-0" data-node-id="20383:198810" data-name="Container">
              <div className="content-stretch flex items-center justify-center relative rounded-[10000000px] shrink-0 size-[45px]" data-node-id="20383:198811" data-name="Button - Attach image">
                <div className="relative shrink-0 size-[24px]" data-node-id="20383:198812" data-name="Icon">
                  <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgIcon1} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}